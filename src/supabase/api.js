import { supabase } from './supabase';
import { logError, toast } from './ux';
import { todayLocal, formatDate, formatSlotLabel } from '../utils/dateUtils';
import { DEAN_CLOSE_RANGE_MAX_DAYS } from '../utils/constants';
import { formatPersonName } from '../utils/authUtils';

let lastNetToastAt = 0;
const notifyNetworkIssueOnce = (error) => {
  const msg = `${error?.message || ''} ${error?.details || ''}`;
  const isNet = !navigator.onLine || [0, 502, 503, 504].includes(error?.status) || /fetch|network|timeout|load failed|connection/i.test(msg);
  if (!isNet) return;
  const now = Date.now();
  if (now - lastNetToastAt > 10000) {
    lastNetToastAt = now;
    toast.warning('Connection issue — some data could not load. Retrying when back online.');
  }
};

// Auto-complete Approved and auto-expire Pending requests whose date has passed.
// Runs silently before any fetch.
const autoCompleteExpired = async (filterColumn, userId) => {
  const today = todayLocal();
  const now   = new Date().toISOString();

  // 1. Approved → Completed (silent, no notification needed — faculty already confirmed)
  await supabase
    .from('requests')
    .update({ status: 'Completed', updated_at: now })
    .eq(filterColumn, userId)
    .eq('status', 'Approved')
    .lt('request_date', today);

  // 2. Pending → Expired: fetch affected rows first so we can notify the student
  const { data: expiring } = await supabase
    .from('requests')
    .select('id, student_id, faculty_id, faculty:profiles!requests_faculty_id_fkey(full_name, name_prefix)')
    .eq(filterColumn, userId)
    .eq('status', 'Pending')
    .lt('request_date', today);

  if (!expiring || expiring.length === 0) return;

  const ids = expiring.map(r => r.id);
  await supabase
    .from('requests')
    .update({ status: 'Expired', updated_at: now })
    .in('id', ids);

  // Notify each student once (only when we're running as the faculty fetch,
  // so filterColumn === 'faculty_id'; the student fetch would double-notify)
  if (filterColumn === 'faculty_id') {
    for (const req of expiring) {
      if (!req.student_id) continue;
      const prefix    = req.faculty?.name_prefix ? `${req.faculty.name_prefix} ` : '';
      const facName   = `${prefix}${req.faculty?.full_name || 'your faculty'}`;
      await insertNotification(
        req.student_id,
        'expired',
        `Your consultation request to ${facName} has expired because it was not responded to in time.`,
        req.id
      );
    }
  }
};

const getMyId = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id || null;
};

const getMyName = async () => {
  const id = await getMyId();
  if (!id) return '';
  const { data } = await supabase.from('profiles').select('full_name, name_prefix, name_suffix').eq('id', id).maybeSingle();
  return formatPersonName(data);
};

const slotText = (ctx, date) =>
  formatSlotLabel(date || ctx?.date, ctx?.startTime, ctx?.endTime) || [ctx?.day, ctx?.time].filter(Boolean).join(' at ');

const insertNotification = async (userId, type, message, requestId = null) => {
  const { error } = await supabase.from('notifications').insert({
    user_id: userId,
    type,
    message,
    request_id: requestId,
    is_read: false,
    sender_id: await getMyId(),
  });
  if (error) logError('[notif] insert failed:', error);
};

export const notifyAllUsers = async (type, message, senderId = null) => {
  let query = supabase.from('profiles').select('id').or('is_active.is.null,is_active.eq.true');
  if (senderId) query = query.neq('id', senderId);
  const { data: recipients, error } = await query;
  if (error) { logError('[notif] fetch recipients failed:', error); return false; }
  if (!recipients?.length) return true;
  const rows = recipients.map(u => ({ user_id: u.id, type, message, request_id: null, is_read: false, sender_id: senderId }));
  const { error: insertError } = await supabase.from('notifications').insert(rows);
  if (insertError) { logError('[notif] broadcast insert failed:', insertError); return false; }
  return true;
};

// ==========================================
// PROFILE API
// ==========================================

/**
 * Get a user's profile from the profiles table.
 */
export const getProfile = async (userId) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    logError('Error fetching profile:', error);
    return null;
  }
  return data;
};

/**
 * Update a user's profile (e.g., name, avatar, status).
 */
export const updateProfile = async (userId, updates) => {
  const { data, error } = await supabase
    .from('profiles')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    logError('Error updating profile:', error);
    return null;
  }
  return data;
};

/**
 * Update faculty availability status.
 */
export const updateFacultyStatus = async (facultyId, status) => {
  return updateProfile(facultyId, { status });
};


// ==========================================
// SCHEDULING API
// ==========================================

/**
 * Fetch aggregate claimed slot counts (Approved / Completed) per schedule and date.
 * Uses SECURITY DEFINER RPC `get_claimed_slot_counts` so students can see cross-student
 * slot occupancy without relaxing per-student RLS on `requests`, with fallback to a direct select.
 */
const fetchClaimedSlotCounts = async (scheduleIds, fromDate = todayLocal()) => {
  if (!scheduleIds || scheduleIds.length === 0) {
    return { countMap: {}, dateMap: {} };
  }

  const { data: rpcRows, error: rpcError } = await supabase.rpc('get_claimed_slot_counts', {
    p_schedule_ids: scheduleIds,
    p_from_date: fromDate,
  });

  if (!rpcError && Array.isArray(rpcRows)) {
    const countMap = {};
    const dateMap = {};
    for (const r of rpcRows) {
      const cnt = Number(r.claimed_count || 0);
      const dayKey = r.request_date ? String(r.request_date).slice(0, 10) : null;
      if (!r.schedule_id || !dayKey || cnt <= 0) continue;
      countMap[r.schedule_id] = (countMap[r.schedule_id] || 0) + cnt;
      const byDate = dateMap[r.schedule_id] || (dateMap[r.schedule_id] = {});
      byDate[dayKey] = (byDate[dayKey] || 0) + cnt;
    }
    return { countMap, dateMap };
  }

  if (rpcError) {
    logError('get_claimed_slot_counts RPC failed, falling back to requests select:', rpcError);
  }

  const { data: requestCounts, error: countError } = await supabase
    .from('requests')
    .select('schedule_id, request_date')
    .in('schedule_id', scheduleIds)
    .in('status', ['Approved', 'Completed'])
    .gte('request_date', fromDate);

  if (countError) {
    logError('Error counting requests:', countError);
    return { countMap: {}, dateMap: {} };
  }

  const countMap = {};
  const dateMap = {};
  (requestCounts || []).forEach(r => {
    const dayKey = r.request_date ? String(r.request_date).slice(0, 10) : null;
    if (!r.schedule_id || !dayKey) return;
    countMap[r.schedule_id] = (countMap[r.schedule_id] || 0) + 1;
    const byDate = dateMap[r.schedule_id] || (dateMap[r.schedule_id] = {});
    byDate[dayKey] = (byDate[dayKey] || 0) + 1;
  });
  return { countMap, dateMap };
};

/**
 * Get all schedules for a faculty member, with computed filled count.
 */
export const getFacultySchedules = async (facultyId) => {
  // Fetch schedules
  const { data: schedules, error } = await supabase
    .from('schedules')
    .select('*')
    .eq('faculty_id', facultyId)
    .order('created_at', { ascending: true });

  if (error) {
    logError('Error fetching schedules:', error);
    return [];
  }

  if (!schedules || schedules.length === 0) return [];

  // Count approved/completed requests per schedule and date via occupancy RPC (with fallback)
  const scheduleIds = schedules.map(s => s.id);
  const { countMap, dateMap } = await fetchClaimedSlotCounts(scheduleIds, todayLocal());

  return schedules.map(s => ({
    ...s,
    filled: countMap[s.id] || 0,
    filledByDate: dateMap[s.id] || {},
  }));
};

export const createSchedule = async (scheduleData) => {
  const { data, error } = await supabase
    .from('schedules')
    .insert([scheduleData])
    .select()
    .single();

  if (error) {
    logError('Error creating schedule:', error);
    return null;
  }
  return data;
};

export const updateSchedule = async (scheduleId, updates) => {
  const { data, error } = await supabase
    .from('schedules')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', scheduleId)
    .select()
    .single();

  if (error) {
    logError('Error updating schedule:', error);
    return null;
  }
  return data;
};

export const deleteSchedule = async (scheduleId) => {
  const { error } = await supabase
    .from('schedules')
    .delete()
    .eq('id', scheduleId);

  if (error) {
    logError('Error deleting schedule:', error);
    return false;
  }
  return true;
};


// ==========================================
// REQUESTS API
// ==========================================

/**
 * Get all requests for a faculty member, with student profile info.
 */
export const getFacultyRequests = async (facultyId) => {
  await autoCompleteExpired('faculty_id', facultyId);
  const { data, error } = await supabase
    .from('requests')
    .select(`
      *,
      student:profiles!requests_student_id_fkey(full_name, avatar_url, avatar_color, email, name_prefix, name_suffix, section),
      schedule:schedules(day, start_time, end_time, max_slots, room)
    `)
    .eq('faculty_id', facultyId)
    .eq('is_faculty_deleted', false)
    .order('created_at', { ascending: false });

  if (error) {
    logError('Error fetching requests:', error);
    notifyNetworkIssueOnce(error);
    return [];
  }

  return (data || []).map(req => {
    const studentName = req.student?.full_name || 'Unknown Student';
    const studentNo = req.student?.email ? req.student.email.split('@')[0] : null;

    return {
      id: req.id,
      name: studentName,
      studentNo: studentNo || null,
      section: req.student?.section || '',
      namePrefix: req.student?.name_prefix || '',
      nameSuffix: req.student?.name_suffix || '',
      avatar: req.student?.avatar_url || null,
      avatarColor: req.student?.avatar_color || null,
      avatarSeed: req.student_id,
      day: req.schedule?.day || 'TBD',
      startTime: req.schedule?.start_time || null,
      endTime: req.schedule?.end_time || null,
      time: req.schedule
        ? `${String(req.schedule.start_time).slice(0, 5)} - ${String(req.schedule.end_time).slice(0, 5)}`
        : 'TBD',
      date: req.request_date,
      created_at: req.created_at,
      schedule_id: req.schedule_id,
      status: req.status,
      subject: req.subject,
      details: req.details,
      consultationType: req.consultation_type || 'General',
      cancel_reason: req.cancel_reason,
      declineReason: req.decline_reason || null,
      facultySeen: req.faculty_seen_at || null,
      statusLog: req.status_log || [],
      messages: req.messages || [],
      facultyNote: req.faculty_note || null,
      max_slots: req.schedule?.max_slots || 1,
      room: req.room || req.schedule?.room || null,
      completionStatus: req.completion_status || null,
      followupDate: req.followup_date || null,
    };
  });
};

/**
 * Update request status. Accepts optional cancelReason, declineReason, facultyNote,
 * completionStatus, requiresFollowup, and followupDate for the close-session workflow.
 */
export const updateRequestStatus = async (
  requestId,
  newStatus,
  cancelReason    = null,
  declineReason   = null,
  facultyNote     = null,
  notifContext    = null,
  room            = null,
  completionStatus  = null,
  requiresFollowup  = false,
  followupDate      = null,
) => {
  const updates = { status: newStatus, updated_at: new Date().toISOString() };
  if (cancelReason    !== null) updates.cancel_reason    = cancelReason;
  if (declineReason   !== null) updates.decline_reason   = declineReason;
  if (facultyNote     !== null) updates.faculty_note     = facultyNote;
  if (room            !== null) updates.room             = room;
  if (newStatus === 'Completed') {
    if (completionStatus !== null) updates.completion_status = completionStatus;
    updates.requires_followup = requiresFollowup || false;
    if (followupDate !== null) updates.followup_date = followupDate;
  }

  const { error } = await supabase
    .from('requests')
    .update(updates)
    .eq('id', requestId);

  if (error) {
    logError('Error updating request status:', error);
    return false;
  }

  // When approving, auto-cancel all other Pending requests for the same slot
  if (newStatus === 'Approved') {
    const { error: rpcErr } = await supabase.rpc('cancel_competing_requests', {
      p_approved_request_id: requestId,
    });
    if (rpcErr) logError('cancel_competing_requests error:', rpcErr);
  }

  // Fire notifications based on new status (4th arg = request_id for deep-link)
  if (notifContext) {
    const { studentId, facultyId } = notifContext;
    const myName = await getMyName();
    const facultyName = notifContext.facultyName ? (myName || notifContext.facultyName) : notifContext.facultyName;
    const studentName = notifContext.studentName ? (myName || notifContext.studentName) : notifContext.studentName;
    if (newStatus === 'Approved' && studentId) {
      await insertNotification(studentId, 'approved', `Your consultation request with ${facultyName} has been approved!`, requestId);
    } else if (newStatus === 'Declined' && studentId) {
      const reason = declineReason ? ` Reason: ${declineReason}` : '';
      await insertNotification(studentId, 'declined', `Your request with ${facultyName} was declined.${reason}`, requestId);
    } else if (newStatus === 'Completed' && studentId && completionStatus === 'rescheduled' && followupDate) {
      await insertNotification(studentId, 'follow_up', `${facultyName} scheduled a follow-up consultation on ${formatDate(followupDate)}.`, requestId);
    } else if (newStatus === 'Completed' && completionStatus === 'no_show_faculty') {
      if (studentId) {
        await insertNotification(
          studentId,
          'completed',
          `Your consultation with ${facultyName} was marked as Faculty No-Show${facultyNote ? ` (${facultyNote})` : ''}.`,
          requestId
        );
      }
      const { data: authData } = await supabase.auth.getUser();
      const myId = authData?.user?.id || null;
      const { data: admins } = await supabase
        .from('profiles')
        .select('id, role, program, department')
        .in('role', ['dean', 'program_chair'])
        .eq('is_active', true);
      let myDept = null;
      if (myId) {
        const { data: myProf } = await supabase
          .from('profiles')
          .select('program, department')
          .eq('id', myId)
          .maybeSingle();
        myDept = myProf?.program || myProf?.department || null;
      }
      const noteText = facultyNote ? `: ${facultyNote}` : '';
      const recipients = (admins || []).filter(p => {
        if (myId && p.id === myId) return false;
        if (p.role === 'dean') return true;
        if (!myDept) return true;
        return (p.program || p.department) === myDept;
      });
      await Promise.all(recipients.map(p =>
        insertNotification(p.id, 'faculty_no_show', `Faculty No-Show logged by ${facultyName}${noteText}.`, requestId)
      ));
    } else if (newStatus === 'Completed' && studentId) {
      await insertNotification(studentId, 'completed', `Your consultation with ${facultyName} has been closed.`, requestId);
    } else if (newStatus === 'Cancelled') {
      // Faculty-initiated cancel → notify student
      if (studentId && facultyName) {
        await insertNotification(studentId, 'cancelled', `${facultyName} cancelled your appointment${cancelReason ? ` (${cancelReason})` : ''}.`, requestId);
      }
      // Student-initiated cancel → notify faculty
      if (facultyId && studentName) {
        await insertNotification(facultyId, 'cancelled', `${studentName} cancelled their appointment on ${slotText(notifContext)}.`, requestId);
      }
    }
  }

  return true;
};

/**
 * Update request subject and details (Student side).
 */
export const updateRequestDetails = async (requestId, subject, details) => {
  const { error } = await supabase
    .from('requests')
    .update({ 
      subject: subject, 
      details: details, 
      updated_at: new Date().toISOString() 
    })
    .eq('id', requestId);

  if (error) {
    logError('Error updating request details:', error);
    return false;
  }
  return true;
};

/**
 * Get all requests for a student, with faculty profile info.
 */
export const getStudentRequests = async (studentId) => {
  await autoCompleteExpired('student_id', studentId);
  const { data, error } = await supabase
    .from('requests')
    .select(`
      *,
      faculty:profiles!requests_faculty_id_fkey(full_name, avatar_url, name_prefix, name_suffix),
      schedule:schedules(day, start_time, end_time, max_slots, room)
    `)
    .eq('student_id', studentId)
    .eq('is_student_deleted', false)
    .order('created_at', { ascending: false });

  if (error) {
    logError('Error fetching student requests:', error);
    notifyNetworkIssueOnce(error);
    return [];
  }

  return (data || []).map(req => {
    const fPrefix = req.faculty?.name_prefix || '';
    const fSuffix = req.faculty?.name_suffix || '';
    const fBase   = req.faculty?.full_name   || 'Faculty Member';
    const facultyDisplay = [fPrefix, fBase, fSuffix].filter(Boolean).join(' ');
    return {
    id: req.id,
    name: facultyDisplay,
    fullName: fBase,
    namePrefix: fPrefix,
    nameSuffix: fSuffix,
    avatar: req.faculty?.avatar_url || null,
    avatarSeed: req.faculty_id,
    day: req.schedule?.day || 'TBD',
    startTime: req.schedule?.start_time || null,
    endTime: req.schedule?.end_time || null,
    time: req.schedule
      ? `${String(req.schedule.start_time).slice(0, 5)} - ${String(req.schedule.end_time).slice(0, 5)}`
      : 'TBD',
    date: req.request_date,
    created_at: req.created_at,
    status: req.status,
    subject: req.subject,
    details: req.details,
    consultationType: req.consultation_type || 'General',
    declineReason: req.decline_reason || null,
    cancelReason: req.cancel_reason || null,
    facultySeen: req.faculty_seen_at || null,
    statusLog: req.status_log || [],
    messages: req.messages || [],
    facultyNote: req.faculty_note || null,
    facultyDeleted: req.is_faculty_deleted ?? false,
    schedule_id: req.schedule_id,
    max_slots: req.schedule?.max_slots || 1,
    room: req.room || req.schedule?.room || null,
    satisfactionRating: req.student_satisfaction_rating || null,
    feedbackNotes: req.student_feedback_notes || null,
    completionStatus: req.completion_status || null,
    followupDate: req.followup_date || null,
    };
  });
};


/**
 * Check if a student already has an active request for a specific faculty.
 */
export const checkActiveRequest = async (studentId, facultyId) => {
  const { data, error } = await supabase
    .from('requests')
    .select('id')
    .eq('student_id', studentId)
    .eq('faculty_id', facultyId)
    .in('status', ['Pending', 'Approved']);

  if (error) {
    logError('Error checking active request:', error);
    return false;
  }
  return data && data.length > 0;
};

/**
 * Check if student already has an active request for a SPECIFIC schedule slot. (#39)
 */
export const checkActiveRequestForSlot = async (studentId, scheduleId) => {
  const { data, error } = await supabase
    .from('requests')
    .select('id')
    .eq('student_id', studentId)
    .eq('schedule_id', scheduleId)
    .in('status', ['Pending', 'Approved']);

  if (error) {
    logError('Error checking slot request:', error);
    return false;
  }
  return data && data.length > 0;
};

/**
 * Get count of active (Pending + Approved) requests for a student. (#40)
 */
export const getActiveRequestCount = async (studentId) => {
  const { count, error } = await supabase
    .from('requests')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', studentId)
    .in('status', ['Pending', 'Approved']);

  if (error) return 0;
  return count || 0;
};

/**
 * Mark a request as seen by faculty. (#33)
 * Called once when faculty first renders the request card.
 */
export const markRequestSeen = async (requestId) => {
  const { error } = await supabase
    .from('requests')
    .update({ faculty_seen_at: new Date().toISOString() })
    .eq('id', requestId)
    .is('faculty_seen_at', null); // only set once

  if (error) logError('Error marking request seen:', error);
};

// ==========================================
// FACULTY DIRECTORY API (Student side)
// ==========================================

export const getAllProfiles = async () => {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, department, program, status, avatar_url, avatar_color, is_active, created_at')
    .neq('full_name', 'Admin')
    .order('role', { ascending: true })
    .order('full_name', { ascending: true });

  if (error) {
    logError('Error fetching all profiles:', error);
    notifyNetworkIssueOnce(error);
    return [];
  }
  return data || [];
};

export const detectRoleFromEmail = (email) => {
  if (!email) return 'student';
  const firstChar = email.charAt(0);
  return /^\d/.test(firstChar) ? 'student' : 'faculty';
};

export const updateUserRole = async (userId, role) => {
  if (!['student', 'faculty', 'program_chair'].includes(role)) return false;
  const { data, error } = await supabase.rpc('admin_set_user_role', { p_user_id: userId, p_role: role });
  if (error || !data) { logError('Error updating user role:', error || new Error('No rows updated')); return false; }
  return true;
};


// ==========================================
// BLOCKED DATES API
// ==========================================

/** Get all blocked date ranges for a faculty member. */
export const getBlockedDates = async (facultyId) => {
  const { data, error } = await supabase
    .from('blocked_dates')
    .select('*')
    .eq('faculty_id', facultyId)
    .order('from_date', { ascending: true });
  if (error) { logError('Error fetching blocked dates:', error); return []; }
  return data || [];
};

/** Create a new blocked date range for a faculty member. */
export const createBlockedDate = async ({ faculty_id, from_date, to_date, reason = '' }) => {
  const { data, error } = await supabase
    .from('blocked_dates')
    .insert([{ faculty_id, from_date, to_date, reason }])
    .select()
    .single();
  if (error) { logError('Error creating blocked date:', error); return null; }
  return data;
};

/**
 * Set out-of-office for a date range:
 * creates a blocked_date, cancels all Pending+Approved requests in range, notifies students.
 */
export const setOutOfOffice = async (facultyId, fromDate, toDate, facultyNameFallback) => {
  const facultyName = (await getMyName()) || facultyNameFallback;
  // 1. Block the date range
  const block = await createBlockedDate({ faculty_id: facultyId, from_date: fromDate, to_date: toDate, reason: 'Out of office' });

  // 2. Fetch affected requests
  const { data: reqs } = await supabase
    .from('requests')
    .select('id, student_id, request_date')
    .eq('faculty_id', facultyId)
    .in('status', ['Pending', 'Approved'])
    .gte('request_date', fromDate)
    .lte('request_date', toDate);

  // 3. Cancel each and notify student
  for (const req of (reqs || [])) {
    await supabase.from('requests').update({
      status: 'Cancelled',
      cancel_reason: 'Faculty is out of office',
      updated_at: new Date().toISOString(),
    }).eq('id', req.id);
    if (req.student_id) {
      await insertNotification(
        req.student_id, 'cancelled',
        `${facultyName} is out of office from ${formatDate(fromDate)} to ${formatDate(toDate)}. Your appointment has been cancelled.`,
        req.id
      );
    }
  }

  // 4. Update faculty status only if OOO range includes today
  const today = todayLocal();
  const isActiveToday = fromDate <= today && toDate >= today;
  if (isActiveToday) {
    await updateProfile(facultyId, { status: 'Out of office' });
  }

  return { block, cancelledCount: (reqs || []).length, statusUpdated: isActiveToday };
};

/** Delete a blocked date range by id. */
export const deleteBlockedDate = async (id) => {
  const { error } = await supabase
    .from('blocked_dates')
    .delete()
    .eq('id', id);
  if (error) { logError('Error deleting blocked date:', error); return false; }
  return true;
};

/** If user has no remaining Out of office block covering today, restore status from 'Out of office' to 'Available'. */
export const restoreStatusIfNoActiveOoo = async (facultyId) => {
  if (!facultyId) return false;
  const today = todayLocal();
  const blocks = await getBlockedDates(facultyId);
  const stillOooToday = (blocks || []).some(
    b => b.reason === 'Out of office' && b.from_date <= today && b.to_date >= today
  );
  if (stillOooToday) return false;
  const { data: prof } = await supabase.from('profiles').select('status').eq('id', facultyId).maybeSingle();
  if (prof?.status === 'Out of office') {
    await updateProfile(facultyId, { status: 'Available' });
    return true;
  }
  return false;
};

/** Check if a specific date (YYYY-MM-DD) is blocked for a faculty member. */
export const isDateBlocked = async (facultyId, dateStr) => {
  const { data, error } = await supabase
    .from('blocked_dates')
    .select('id, reason')
    .eq('faculty_id', facultyId)
    .lte('from_date', dateStr)
    .gte('to_date', dateStr)
    .limit(1);
  if (error) { logError('Error checking blocked date:', error); return null; }
  return (data && data.length > 0) ? data[0] : null;
};

export const getDeanBlockedDates = async () => {
  const { data, error } = await supabase
    .from('dean_blocked_dates')
    .select('id, date, reason')
    .order('date', { ascending: true });
  if (error) { logError('getDeanBlockedDates', error); return []; }
  return data || [];
};

export const addDeanBlockedDate = async (date, reason, createdBy) => {
  const { data, error } = await supabase
    .from('dean_blocked_dates')
    .insert({ date, reason, created_by: createdBy })
    .select('id, date, reason')
    .single();
  if (error) { logError('addDeanBlockedDate', error); return null; }
  return data;
};

export const deanCountBookingsOnDate = async (date) => {
  const { data, error } = await supabase.rpc('dean_count_bookings_on_date', { p_date: date });
  if (error) { logError('deanCountBookingsOnDate', error); return null; }
  return data ?? 0;
};

export const deanCloseDate = async (date, reason) => {
  const { data, error } = await supabase.rpc('dean_close_date', { p_date: date, p_reason: reason });
  if (error) { logError('deanCloseDate', error); return null; }
  return typeof data === 'string' ? JSON.parse(data) : data;
};

export const deanCloseDateRange = async (dates, reason) => {
  const closed = [];
  const failed = [];
  const unique = [...new Set(dates)].sort();
  const batch = unique.slice(0, DEAN_CLOSE_RANGE_MAX_DAYS);
  const skipped = unique.slice(DEAN_CLOSE_RANGE_MAX_DAYS);
  let cancelled = 0;
  if (!reason?.trim()) return { closed, skipped: unique, failed, cancelled };

  const alreadyClosed = new Set((await getDeanBlockedDates()).map(d => d.date));
  const today = todayLocal();
  for (const date of batch) {
    if (date < today || alreadyClosed.has(date)) { skipped.push(date); continue; }
    let result = null;
    try {
      result = await deanCloseDate(date, reason.trim());
    } catch (err) {
      logError('deanCloseDateRange', err);
    }
    if (result) {
      closed.push(result);
      cancelled += Number(result.cancelled) || 0;
    } else {
      const latest = await getDeanBlockedDates();
      if (latest.some(d => d.date === date)) skipped.push(date);
      else failed.push(date);
    }
  }
  return { closed, skipped: skipped.sort(), failed, cancelled };
};

export const removeDeanBlockedDate = async (id) => {
  const { error } = await supabase
    .from('dean_blocked_dates')
    .delete()
    .eq('id', id);
  if (error) { logError('removeDeanBlockedDate', error); return false; }
  return true;
};

export const isDeanBlockedDate = async (dateStr) => {
  const { data, error } = await supabase
    .from('dean_blocked_dates')
    .select('reason')
    .eq('date', dateStr)
    .maybeSingle();
  if (error) return null;
  return data || null;
};

export const getAllRequests = async () => {
  const { data, error } = await supabase
    .from('requests')
    .select('id, status, request_date, created_at, student_id, faculty_id, subject, student:profiles!requests_student_id_fkey(full_name), faculty:profiles!requests_faculty_id_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    logError('Error fetching all requests:', error);
    return [];
  }
  return (data || []).map(r => ({
    id: r.id,
    status: r.status,
    date: r.request_date || r.created_at,
    studentId: r.student_id,
    facultyId: r.faculty_id,
    studentName: r.student?.full_name || '—',
    facultyName: r.faculty?.full_name || '—',
    subject: r.subject || null,
  }));
};

export const getAllRequestsAdmin = async () => {
  const { data, error } = await supabase.rpc('admin_get_all_requests');
  if (error) {
    logError('Error fetching all requests (admin RPC):', error);
    notifyNetworkIssueOnce(error);
    return [];
  }
  return (data || []).map(r => ({
    id: r.id,
    status: r.status,
    date: r.request_date,
    createdAt: r.created_at,
    studentId: r.student_id,
    facultyId: r.faculty_id,
    studentName: r.student_name || '—',
    studentNo: r.student_email ? r.student_email.split('@')[0] : null,
    studentProgram: r.student_program || null,
    studentSection: r.student_section || null,
    facultyName: r.faculty_name || '—',
    facultyDept: r.faculty_department || 'CCS',
    subject: r.subject || null,
    details: r.details || null,
    declineReason: r.decline_reason || null,
    cancelReason: r.cancel_reason || null,
    consultationType: r.consultation_type || 'General',
    room: r.room || null,
    startTime: r.start_time || null,
    endTime: r.end_time || null,
    satisfactionRating: r.student_satisfaction_rating || null,
    feedbackNotes: r.student_feedback_notes || null,
    completionStatus: r.completion_status || null,
    pcRemarks: r.pc_remarks || null,
    pcReviewedAt: r.pc_reviewed_at || null,
    deanNotes: r.dean_intervention_notes || null,
    deanReviewedAt: r.dean_reviewed_at || null,
    requiresFollowup: r.requires_followup || false,
    followupDate: r.followup_date || null,
    studentUserNumber: r.student_user_number ?? null,
  }));
};

export const submitRating = async (requestId, rating, notes = null) => {
  const { data, error } = await supabase
    .from('requests')
    .update({
      student_satisfaction_rating: rating,
      student_feedback_notes: notes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', requestId)
    .is('student_satisfaction_rating', null)
    .select('id');
  if (error) { logError('Error submitting rating:', error); return false; }
  return (data || []).length > 0;
};

export const submitPCReport = async (requestId, pcRemarks, deanUserId, facultyName, _facultyId) => {
  const { data: saved, error } = await supabase.rpc('pc_submit_report', { p_request_id: requestId, p_remarks: pcRemarks });
  if (error || !saved) { logError('Error submitting PC report:', error || new Error('No rows updated')); return false; }
  if (deanUserId) {
    await insertNotification(
      deanUserId,
      'pc_report',
      `Program Chair flagged a concern about ${facultyName}. Review recommended.`,
      requestId
    );
  }
  return true;
};

export const submitDeanIntervention = async (requestId, notes, facultyId, facultyName, deanNameFallback) => {
  const { data: { user: authUser } = {} } = await supabase.auth.getUser();
  if (authUser?.id && facultyId && authUser.id === facultyId) {
    logError('Conflict of interest: Dean cannot add intervention notes on own consultation', new Error('COI_SELF_NOTE'));
    return false;
  }
  const deanName = (await getMyName()) || deanNameFallback;
  const deanLabel = !deanName || /^dean\b/i.test(deanName) ? 'The Dean' : `The Dean, ${deanName},`;
  const { data: saved, error } = await supabase.rpc('dean_submit_intervention', { p_request_id: requestId, p_notes: notes });
  if (error || !saved) { logError('Error saving dean intervention:', error || new Error('No rows updated')); return false; }
  if (facultyId) {
    await insertNotification(
      facultyId,
      'dean_intervention',
      `${deanLabel} has reviewed a consultation concern and left a remark for you.`,
      requestId
    );
    const { data: fac } = await supabase.from('profiles').select('program').eq('id', facultyId).maybeSingle();
    const { data: chairs } = await supabase
      .from('profiles')
      .select('id')
      .eq('role', 'program_chair')
      .eq('program', fac?.program || 'CCS');
    await Promise.all((chairs || []).map(c => insertNotification(
      c.id,
      'dean_intervention',
      `${deanLabel} reviewed the concern you flagged about ${facultyName} and left an intervention note.`,
      requestId
    )));
  }
  return true;
};

const DAY_ORDER = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

// Compute the next bookable slot label + whether one exists, given a faculty's schedules.
// Handles both 'recurring' (by day-of-week) and 'one-time' (by specific_date) slots.
// Skips slots that are time-expired AND slots where filled >= max_slots (fully booked).
export const computeNextSlot = (schedules) => {
  const now = new Date();
  const todayIdx = now.getDay();

  let bestDiff = Infinity;
  let best = null;
  let bestDate = null; // actual Date object for the best candidate

  const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const isFullOn = (s, d) => (s.filledByDate ? (s.filledByDate[dateKey(d)] || 0) : (s.filled ?? 0)) >= (s.max_slots ?? 1);

  for (const s of (schedules || [])) {

    if (s.schedule_type === 'one-time') {
      if (!s.specific_date) continue;
      // Parse as local date to avoid timezone offset shifting the day
      const [sy, smo, sd] = s.specific_date.split('-').map(Number);
      const slotDate = new Date(sy, smo - 1, sd);
      const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (slotDate < todayOnly) continue; // past date — skip

      // If it's today, check if end time has already passed
      if (slotDate.getTime() === todayOnly.getTime()) {
        const [eh, em] = String(s.end_time || '').split(':').map(Number);
        if (!isNaN(eh)) {
          const slotEnd = new Date(now);
          slotEnd.setHours(eh, em || 0, 0, 0);
          if (now > slotEnd) continue; // time-expired today
        }
      }

      if (isFullOn(s, slotDate)) continue;
      const diffDays = (slotDate - todayOnly) / 86400000;
      if (diffDays < bestDiff) { bestDiff = diffDays; best = s; bestDate = slotDate; }

    } else {
      // Recurring: find next occurrence by day-of-week
      if (!s.day) continue;
      const idx = DAY_ORDER.indexOf(s.day);
      if (idx < 0) continue;
      let diff = (idx - todayIdx + 7) % 7;

      // If today, check if end time has passed — if so, push to next week
      if (diff === 0) {
        const [eh, em] = String(s.end_time || '').split(':').map(Number);
        if (!isNaN(eh)) {
          const slotEnd = new Date(now);
          slotEnd.setHours(eh, em || 0, 0, 0);
          if (now > slotEnd) diff = 7;
        }
      }

      let candidate = null;
      for (let week = 0; week <= 4; week++) {
        const probe = new Date(now);
        probe.setDate(now.getDate() + diff);
        if (!isFullOn(s, probe)) {
          candidate = probe;
          break;
        }
        diff += 7;
      }
      if (!candidate) continue;
      if (diff < bestDiff) {
        bestDiff = diff;
        best = s;
        bestDate = candidate;
      }
    }
  }

  if (!best) return { nextSlot: null, hasBookableSlot: false };

  const dateLabel = bestDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const [h, m] = String(best.start_time || '').split(':').map(Number);
  let nextSlot = dateLabel;
  if (!isNaN(h)) {
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour = h % 12 || 12;
    const minStr = m > 0 ? `:${String(m).padStart(2, '0')}` : '';
    nextSlot = `${dateLabel} · ${hour}${minStr} ${ampm}`;
  }
  return { nextSlot, hasBookableSlot: true };
};

/**
 * Get all faculty members with their next bookable slot pre-computed.
 * Fetches active request counts per schedule so computeNextSlot can
 * correctly skip fully-booked slots when evaluating availability.
 */
export const getAllFaculty = async () => {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, avatar_url, avatar_color, status, department, program, name_prefix, name_suffix, is_active, schedules(id, day, specific_date, start_time, end_time, schedule_type, max_slots)')
    .in('role', ['faculty', 'program_chair', 'dean'])
    .neq('full_name', 'Admin')
    .eq('is_active', true)
    .order('full_name', { ascending: true });

  if (error) {
    logError('Error fetching faculty:', error);
    notifyNetworkIssueOnce(error);
    return [];
  }

  // Option A: Dean & Program Chair appear only once they have at least one active consultation schedule
  const visibleRows = (data || []).filter(f => f.role === 'faculty' || (f.schedules || []).length > 0);

  // Collect all schedule ids across all visible faculty so we can batch-count in one query
  const allScheduleIds = visibleRows.flatMap(f => (f.schedules || []).map(s => s.id));
  const { countMap: fillMap, dateMap: dateFillMap } = await fetchClaimedSlotCounts(allScheduleIds, todayLocal());

  return visibleRows.map(f => {
    const prefix = f.name_prefix || '';
    const suffix = f.name_suffix || '';
    const base   = f.full_name   || 'Faculty Member';
    const displayName = [prefix, base, suffix].filter(Boolean).join(' ');

    // Attach filled counts so computeNextSlot can skip full slots
    const schedulesWithFill = (f.schedules || []).map(s => ({
      ...s,
      filled: fillMap[s.id] || 0,
      filledByDate: dateFillMap[s.id] || {},
    }));

    const { nextSlot, hasBookableSlot } = computeNextSlot(schedulesWithFill);
    return {
      id: f.id,
      role: f.role,
      name: displayName,
      fullName: base,
      namePrefix: prefix,
      nameSuffix: suffix,
      avatar: f.avatar_url || null,
      avatarColor: f.avatar_color || null,
      status: f.status || 'Available',
      dept: f.program || f.department || 'CCS',
      nextSlot,
      hasBookableSlot,
      schedules: schedulesWithFill,
    };
  });
};

/**
 * Get schedules for a specific faculty member (student booking view).
 * Includes filled count to show available slots.
 */
export const getSchedulesForFaculty = async (facultyId) => {
  // Reuse the same logic as getFacultySchedules
  return getFacultySchedules(facultyId);
};

/**
 * Submit a new appointment request via atomic RPC.
 *
 * Uses submit_request_atomic() which holds a pg_advisory_xact_lock
 * on the schedule row so concurrent submissions are serialized at the
 * DB layer — first commit wins, second gets SLOT_FULL.
 *
 * Returns:
 *   { data }           — success, data is the inserted request row
 *   { error: 'SLOT_FULL' }  — slot was taken by a concurrent booking
 *   { error: 'OTHER' }      — any other DB error
 */
export const submitRequest = async (requestData, notifContext = null) => {
  const { data: rpcData, error } = await supabase.rpc('submit_request_atomic', {
    p_student_id:        requestData.student_id,
    p_faculty_id:        requestData.faculty_id,
    p_schedule_id:       requestData.schedule_id,
    p_subject:           requestData.subject      ?? '',
    p_details:           requestData.details       ?? '',
    p_request_date:      requestData.request_date,
    p_consultation_type: requestData.consultation_type ?? 'General',
  });

  if (error) {
    const isSlotFull = error.message?.includes('SLOT_FULL') ||
                       error.details?.includes('SLOT_FULL') ||
                       error.hint?.includes('SLOT_FULL');
    if (isSlotFull) return { error: 'SLOT_FULL' };
    if (error.message?.includes('ALREADY_REQUESTED')) return { error: 'ALREADY_REQUESTED' };
    if (error.message?.includes('DATE_BLOCKED')) return { error: 'DATE_BLOCKED' };
    if (error.message?.includes('DATE_CLOSED')) return { error: 'DATE_CLOSED' };
    logError('Error submitting request:', error);
    return { error: 'OTHER' };
  }

  // rpc() with a RETURNS json function gives us the row as a plain object
  const inserted = typeof rpcData === 'string' ? JSON.parse(rpcData) : rpcData;

  if (notifContext?.facultyId && notifContext?.studentName && inserted?.id) {
    const { facultyId } = notifContext;
    const studentName = (await getMyName()) || notifContext.studentName;
    await insertNotification(
      facultyId,
      'new_request',
      `${studentName} requested a consultation on ${slotText(notifContext, requestData.request_date)}.`,
      inserted.id
    );
  }

  return { data: inserted };
};

export const rescheduleRequest = async (oldRequestId, scheduleId, requestDate, notifContext = null) => {
  const { data, error } = await supabase.rpc('student_reschedule_request', {
    p_old_request_id: oldRequestId,
    p_schedule_id: scheduleId,
    p_request_date: requestDate,
  });
  if (error) {
    if (error.message?.includes('SLOT_FULL')) return { error: 'SLOT_FULL' };
    if (error.message?.includes('DATE_CLOSED')) return { error: 'DATE_CLOSED' };
    logError('Error rescheduling request:', error);
    return { error: 'OTHER' };
  }
  const inserted = typeof data === 'string' ? JSON.parse(data) : data;
  if (notifContext?.facultyId && notifContext?.studentName && inserted?.id) {
    const { facultyId } = notifContext;
    const studentName = (await getMyName()) || notifContext.studentName;
    await insertNotification(facultyId, 'new_request', `${studentName} rescheduled their consultation to ${slotText(notifContext, requestDate)}.`, inserted.id);
  }
  return { data: inserted };
};

/**
 * Soft delete a request (History cleaning).
 * Hides it from the specific user side.
 */
export const deleteRequest = async (id, role = 'student') => {
  const column = role === 'faculty' ? 'is_faculty_deleted' : 'is_student_deleted';
  const { error } = await supabase
    .from('requests')
    .update({ [column]: true, updated_at: new Date().toISOString() })
    .eq('id', id);
  
  if (error) {
    logError('Error soft deleting request:', error);
    return false;
  }
  return true;
};

/**
 * Restore a soft-deleted request (un-archive).
 */
export const restoreRequest = async (id, role = 'student') => {
  const column = role === 'faculty' ? 'is_faculty_deleted' : 'is_student_deleted';
  const { error } = await supabase
    .from('requests')
    .update({ [column]: false, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) { logError('Error restoring request:', error); return false; }
  return true;
};

/**
 * Get archived (soft-deleted) requests for a student or faculty member.
 */
export const getArchivedRequests = async (userId, role = 'student') => {
  const isStudent = role === 'student';
  const col = isStudent ? 'student_id' : 'faculty_id';
  const deletedCol = isStudent ? 'is_student_deleted' : 'is_faculty_deleted';
  const joinCol = isStudent
    ? 'faculty:profiles!requests_faculty_id_fkey(full_name, name_prefix, name_suffix)'
    : 'student:profiles!requests_student_id_fkey(full_name)';

  const { data, error } = await supabase
    .from('requests')
    .select(`id, status, subject, request_date, updated_at, ${joinCol}`)
    .eq(col, userId)
    .eq(deletedCol, true)
    .order('updated_at', { ascending: false });

  if (error) { logError('Error fetching archived requests:', error); return []; }

  return (data || []).map(r => ({
    id: r.id,
    status: r.status,
    subject: r.subject || '—',
    date: r.request_date,
    updatedAt: r.updated_at,
    otherParty: isStudent
      ? [r.faculty?.name_prefix, r.faculty?.full_name, r.faculty?.name_suffix].filter(Boolean).join(' ')
      : (r.student?.full_name || '—'),
  }));
};

/**
 * Upload profile avatar to Supabase Storage.
 */
export const uploadAvatar = async (userId, file) => {
  const fileExt = file.name.split('.').pop();
  const fileName = `${Date.now()}.${fileExt}`;
  const filePath = `${userId}/${fileName}`;

  // Upload file
  const { error: uploadError } = await supabase.storage
    .from('profiles')
    .upload(filePath, file);

  if (uploadError) {
    logError('Error uploading avatar:', uploadError);
    return null;
  }

  // Get public URL
  const { data: { publicUrl } } = supabase.storage
    .from('profiles')
    .getPublicUrl(filePath);

  return publicUrl;
};

export const toggleUserActive = async (userId, isActive) => {
  const { data, error } = await supabase.rpc('admin_set_user_active', { p_user_id: userId, p_active: isActive });
  if (error || !data) { logError('Error toggling user active:', error || new Error('No rows updated')); return false; }
  return true;
};
