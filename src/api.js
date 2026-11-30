import { supabase, SUPABASE_URL, SUPABASE_KEY } from './lib/supabase.js';

const CACHE_KEY = 'room-ledger-swr-v2';

function mapAdminRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
  };
}

export function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '');
}

export function getCachedLedger() {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.roommates || !parsed.settings) return null;
    return { ...parsed, user: null, admin: null };
  } catch {
    return null;
  }
}

export function setCachedLedger(snapshot) {
  try {
    if (!snapshot) return;
    const { admin: _a, user: _u, ...publicPart } = snapshot;
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(publicPart));
  } catch {
    // ignore quota errors
  }
}

async function getCurrentUser() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const [adminRes, profileRes] = await Promise.all([
    supabase
      .from('room_admins')
      .select('id, user_id, username, display_name, role, created_at')
      .eq('user_id', session.user.id)
      .maybeSingle(),
    supabase
      .from('room_profiles')
      .select('id, user_id, full_name, phone, created_at')
      .eq('user_id', session.user.id)
      .maybeSingle(),
  ]);

  const adminRow = adminRes.data;
  const profileRow = profileRes.data;

  if (!adminRow && !profileRow) return null;

  return {
    userId: session.user.id,
    email: session.user.email,
    displayName: adminRow?.display_name || profileRow?.full_name || 'Member',
    phone: profileRow?.phone || null,
    username: adminRow?.username || null,
    isAdmin: Boolean(adminRow),
    adminId: adminRow?.id || null,
    role: adminRow ? adminRow.role : 'member',
  };
}

async function requireActor() {
  const user = await getCurrentUser();
  if (!user || !user.isAdmin) throw new Error('Admin sign-in required.');
  return user;
}

async function callManageAdmins(payload, requireAuth = true) {
  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_KEY,
  };

  if (requireAuth) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Admin sign-in required.');
    }
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const res = await fetch(`${SUPABASE_URL}/functions/v1/manage-admins`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed.');
  }
  return data;
}

function logAuditAsync(actor, action, details = '') {
  supabase
    .from('room_audit_log')
    .insert({ actor, action, details })
    .then(() => {});
}

export const api = {
  async getLedger() {
    const [user, settingsRes, roommatesRes, mealsRes, settleRes, extrasRes] = await Promise.all([
      getCurrentUser(),
      supabase.from('room_settings').select('key, value'),
      supabase
        .from('room_roommates')
        .select('id, name, role_label, custom_rent, active, sort_order')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true }),
      supabase
        .from('room_meals')
        .select('date, roommate_id, morning, afternoon, night, updated_by, updated_at'),
      supabase
        .from('room_settlements')
        .select('cycle_key, roommate_id, paid, paid_at, updated_by'),
      supabase
        .from('room_extra_expenses')
        .select('id, cycle_key, title, amount, category, split_among, paid_by, created_at, created_by')
        .order('id', { ascending: false }),
    ]);

    if (settingsRes.error) throw new Error(settingsRes.error.message);
    if (roommatesRes.error) throw new Error(roommatesRes.error.message);
    if (mealsRes.error) throw new Error(mealsRes.error.message);
    if (settleRes.error) throw new Error(settleRes.error.message);
    if (extrasRes.error) throw new Error(extrasRes.error.message);

    const settingsMap = {};
    for (const row of settingsRes.data || []) {
      settingsMap[row.key] = row.value;
    }

    const settings = {
      roomTitle: settingsMap.room_title || 'Our Room — Ledger',
      roomSubtitle: settingsMap.room_subtitle || 'Dormitory Record',
      mealPrice: Number(settingsMap.meal_price || 40),
      rentPerPerson: Number(settingsMap.rent_per_person || 2200),
      dueDay: Number(settingsMap.due_day || 10),
      defaultPinActive: settingsMap.default_pin_active === 'true',
    };

    const roommates = (roommatesRes.data || []).map((r) => ({
      id: r.id,
      name: r.name,
      roleLabel: r.role_label,
      customRent: r.custom_rent,
      active: Boolean(r.active),
      sortOrder: r.sort_order,
    }));

    const meals = {};
    for (const row of mealsRes.data || []) {
      if (!meals[row.date]) meals[row.date] = {};
      meals[row.date][row.roommate_id] = {
        m: Boolean(row.morning),
        a: Boolean(row.afternoon),
        n: Boolean(row.night),
        updatedBy: row.updated_by,
        updatedAt: row.updated_at,
      };
    }

    const settlements = {};
    for (const row of settleRes.data || []) {
      if (!settlements[row.cycle_key]) settlements[row.cycle_key] = {};
      settlements[row.cycle_key][row.roommate_id] = {
        paid: Boolean(row.paid),
        paidAt: row.paid_at,
        updatedBy: row.updated_by,
      };
    }

    const extraExpenses = (extrasRes.data || []).map((e) => ({
      id: e.id,
      cycleKey: e.cycle_key,
      title: e.title,
      amount: e.amount,
      category: e.category || 'Utilities',
      splitAmong: Array.isArray(e.split_among) ? e.split_among : null,
      paidBy: e.paid_by,
      createdAt: e.created_at,
      createdBy: e.created_by,
    }));

    const snapshot = {
      settings,
      roommates,
      meals,
      settlements,
      extraExpenses,
      user,
      admin: user?.isAdmin ? user : null,
    };
    setCachedLedger(snapshot);
    return snapshot;
  },

  async getAudit() {
    const { data, error } = await supabase
      .from('room_audit_log')
      .select('id, actor, action, details, created_at')
      .order('id', { ascending: false })
      .limit(60);
    if (error) throw new Error(error.message);
    return {
      logs: (data || []).map((l) => ({
        id: l.id,
        actor: l.actor,
        action: l.action,
        details: l.details,
        createdAt: l.created_at,
      })),
    };
  },

  async login(identifier, password) {
    const raw = String(identifier || '').trim();
    const digits = normalizePhone(raw);
    const isPhoneInput = /^[\d\s+\-()]+$/.test(raw) && digits.length >= 8;

    let email;
    if (raw.includes('@')) {
      email = raw.toLowerCase();
    } else if (isPhoneInput) {
      email = `u_${digits}@room-ledger.local`;
    } else {
      email = `${raw.toLowerCase()}@room-ledger.local`;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error('Invalid phone number/username or passcode.');
    }

    const user = await getCurrentUser();
    if (!user) {
      await supabase.auth.signOut();
      throw new Error('Account profile not found.');
    }
    return { user };
  },

  async register({ fullName, phone, password }) {
    const res = await callManageAdmins(
      {
        action: 'register',
        fullName: String(fullName || '').trim(),
        phone,
        password,
      },
      false
    );

    const { error } = await supabase.auth.signInWithPassword({
      email: res.email,
      password,
    });
    if (error) {
      throw new Error('Registered, but sign-in failed. Please try signing in.');
    }

    const user = await getCurrentUser();
    return { user };
  },

  async logout() {
    await supabase.auth.signOut();
    return { ok: true };
  },

  async saveMeals(date, entries, actorHint) {
    const actor = actorHint?.isAdmin ? actorHint : await requireActor();
    const now = new Date().toISOString();
    const rows = Object.entries(entries).map(([roommateIdStr, slots]) => ({
      date,
      roommate_id: Number(roommateIdStr),
      morning: Boolean(slots.m),
      afternoon: Boolean(slots.a),
      night: Boolean(slots.n),
      updated_at: now,
      updated_by: actor.displayName,
    }));

    const { error } = await supabase
      .from('room_meals')
      .upsert(rows, { onConflict: 'date,roommate_id' });
    if (error) throw new Error(error.message);

    logAuditAsync(actor.displayName, 'Updated daily meals', `Date ${date}`);
    return { now, updatedBy: actor.displayName };
  },

  async toggleSettlement(cycleKey, roommateId, paid, personName = '', actorHint) {
    const actor = actorHint?.isAdmin ? actorHint : await requireActor();
    const paidAt = paid ? new Date().toISOString() : null;
    const { error } = await supabase
      .from('room_settlements')
      .upsert(
        {
          cycle_key: cycleKey,
          roommate_id: Number(roommateId),
          paid: Boolean(paid),
          paid_at: paidAt,
          updated_by: actor.displayName,
        },
        { onConflict: 'cycle_key,roommate_id' }
      );
    if (error) throw new Error(error.message);

    logAuditAsync(
      actor.displayName,
      paid ? 'Marked settled' : 'Marked due',
      `${personName || `Roommate #${roommateId}`} (${cycleKey})`
    );
    return { paidAt, updatedBy: actor.displayName };
  },

  async addExpense({ cycleKey, title, amount, category, splitAmong, paidBy }, actorHint) {
    const actor = actorHint?.isAdmin ? actorHint : await requireActor();
    const numAmount = Math.round(Number(amount));
    const cleanCategory = String(category || 'Utilities').trim() || 'Utilities';
    const cleanSplit =
      Array.isArray(splitAmong) && splitAmong.length > 0
        ? splitAmong.map((id) => Number(id))
        : null;

    const { data, error } = await supabase
      .from('room_extra_expenses')
      .insert({
        cycle_key: cycleKey,
        title: String(title).trim(),
        amount: numAmount,
        category: cleanCategory,
        split_among: cleanSplit,
        paid_by: paidBy ? String(paidBy).trim() : null,
        created_by: actor.displayName,
      })
      .select('id, cycle_key, title, amount, category, split_among, paid_by, created_at, created_by')
      .single();
    if (error) throw new Error(error.message);

    logAuditAsync(
      actor.displayName,
      'Added room expense',
      `${title} [${cleanCategory}] (₹${numAmount}, ${cycleKey})`
    );

    return {
      id: data.id,
      cycleKey: data.cycle_key,
      title: data.title,
      amount: data.amount,
      category: data.category || 'Utilities',
      splitAmong: Array.isArray(data.split_among) ? data.split_among : null,
      paidBy: data.paid_by,
      createdAt: data.created_at,
      createdBy: data.created_by,
    };
  },

  async deleteExpense(id, actorHint) {
    const actor = actorHint?.isAdmin ? actorHint : await requireActor();
    const { error } = await supabase.from('room_extra_expenses').delete().eq('id', Number(id));
    if (error) throw new Error(error.message);

    logAuditAsync(actor.displayName, 'Removed room expense', `Expense #${id}`);
  },

  async addRoommate({ name, roleLabel, customRent }) {
    const actor = await requireActor();
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Roommate name is required.');

    const { data: existing } = await supabase
      .from('room_roommates')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1);

    const nextSort = (existing?.[0]?.sort_order ?? -1) + 1;
    const { error } = await supabase.from('room_roommates').insert({
      name: cleanName,
      role_label: String(roleLabel || 'Roommate').trim() || 'Roommate',
      custom_rent:
        customRent === '' || customRent === null || customRent === undefined
          ? null
          : Math.max(0, Math.round(Number(customRent))),
      active: true,
      sort_order: nextSort,
    });
    if (error) throw new Error(error.message);

    logAuditAsync(actor.displayName, 'Added roommate', cleanName);
    return this.getLedger();
  },

  async updateRoommate(id, payload) {
    const actor = await requireActor();
    const patch = {};
    if (payload.name !== undefined) patch.name = String(payload.name).trim();
    if (payload.roleLabel !== undefined) patch.role_label = String(payload.roleLabel).trim() || 'Roommate';
    if (payload.customRent !== undefined) {
      patch.custom_rent =
        payload.customRent === '' || payload.customRent === null
          ? null
          : Math.max(0, Math.round(Number(payload.customRent)));
    }
    if (payload.active !== undefined) patch.active = Boolean(payload.active);

    const { error } = await supabase.from('room_roommates').update(patch).eq('id', Number(id));
    if (error) throw new Error(error.message);

    logAuditAsync(actor.displayName, 'Updated roommate', patch.name || `ID ${id}`);
    return this.getLedger();
  },

  async deleteRoommate(id) {
    const actor = await requireActor();
    const { count } = await supabase
      .from('room_roommates')
      .select('id', { count: 'exact', head: true });
    if ((count ?? 0) <= 1) {
      throw new Error('At least one roommate must remain in the ledger.');
    }

    const { error } = await supabase.from('room_roommates').delete().eq('id', Number(id));
    if (error) throw new Error(error.message);

    logAuditAsync(actor.displayName, 'Removed roommate', `ID ${id}`);
    return this.getLedger();
  },

  async updateSettings({ roomTitle, roomSubtitle, mealPrice, rentPerPerson, dueDay }) {
    const actor = await requireActor();
    const updates = [];
    if (roomTitle !== undefined) {
      updates.push({ key: 'room_title', value: String(roomTitle).trim() || 'Our Room — Ledger' });
    }
    if (roomSubtitle !== undefined) {
      updates.push({ key: 'room_subtitle', value: String(roomSubtitle).trim() || 'Dormitory Record' });
    }
    if (mealPrice !== undefined) {
      updates.push({ key: 'meal_price', value: String(Math.max(0, Math.round(Number(mealPrice)))) });
    }
    if (rentPerPerson !== undefined) {
      updates.push({ key: 'rent_per_person', value: String(Math.max(0, Math.round(Number(rentPerPerson)))) });
    }
    if (dueDay !== undefined) {
      updates.push({ key: 'due_day', value: String(Math.min(28, Math.max(1, Math.round(Number(dueDay))))) });
    }

    const { error } = await supabase
      .from('room_settings')
      .upsert(updates, { onConflict: 'key' });
    if (error) throw new Error(error.message);

    logAuditAsync(actor.displayName, 'Updated room settings', 'Rates & cycle configuration');
    return this.getLedger();
  },

  async getAdmins() {
    const data = await callManageAdmins({ action: 'list' });
    return { admins: (data.admins || []).map(mapAdminRow) };
  },

  async getMembersAndAdmins() {
    const data = await callManageAdmins({ action: 'list-members' });
    return {
      members: (data.members || []).map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.full_name,
        phone: m.phone,
        createdAt: m.created_at,
      })),
      admins: (data.admins || []).map(mapAdminRow),
    };
  },

  async promoteMember(userId) {
    const data = await callManageAdmins({ action: 'promote', userId });
    return {
      members: (data.members || []).map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.full_name,
        phone: m.phone,
        createdAt: m.created_at,
      })),
      admins: (data.admins || []).map(mapAdminRow),
    };
  },

  async demoteAdmin(userId) {
    const data = await callManageAdmins({ action: 'demote', userId });
    return {
      members: (data.members || []).map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.full_name,
        phone: m.phone,
        createdAt: m.created_at,
      })),
      admins: (data.admins || []).map(mapAdminRow),
    };
  },

  async addAdmin({ username, displayName, password }) {
    const data = await callManageAdmins({
      action: 'create',
      username,
      displayName,
      password,
    });
    return { admins: (data.admins || []).map(mapAdminRow) };
  },

  async changePassword(currentPassword, newPassword) {
    const user = await getCurrentUser();
    if (!user) throw new Error('Sign-in required.');
    if (!newPassword || String(newPassword).length < 6) {
      throw new Error('New passcode must be at least 6 characters.');
    }

    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (verifyErr) {
      throw new Error('Current passcode is incorrect.');
    }

    const { error: updErr } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (updErr) {
      throw new Error(updErr.message || 'Failed to update passcode.');
    }

    if (user.isAdmin) {
      await supabase
        .from('room_settings')
        .upsert({ key: 'default_pin_active', value: 'false' }, { onConflict: 'key' });
      logAuditAsync(user.displayName, 'Changed passcode', 'Updated personal credentials');
    }
    return { ok: true };
  },

  async deleteAdmin(id) {
    const data = await callManageAdmins({ action: 'delete', id });
    return { admins: (data.admins || []).map(mapAdminRow) };
  },

  async importLegacy(legacyData) {
    const actor = await requireActor();
    const { data: roommates, error: rmErr } = await supabase
      .from('room_roommates')
      .select('id, name');
    if (rmErr) throw new Error(rmErr.message);

    const byName = new Map((roommates || []).map((r) => [r.name.toLowerCase(), r.id]));
    const now = new Date().toISOString();

    const mealRows = [];
    let importedDays = 0;
    if (legacyData?.meals && typeof legacyData.meals === 'object') {
      for (const [dateStr, peopleMap] of Object.entries(legacyData.meals)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !peopleMap) continue;
        for (const [name, slots] of Object.entries(peopleMap)) {
          const rid = byName.get(name.toLowerCase());
          if (!rid || !slots) continue;
          mealRows.push({
            date: dateStr,
            roommate_id: rid,
            morning: Boolean(slots.m),
            afternoon: Boolean(slots.a),
            night: Boolean(slots.n),
            updated_at: now,
            updated_by: actor.displayName,
          });
        }
        importedDays += 1;
      }
    }

    if (mealRows.length > 0) {
      const { error } = await supabase
        .from('room_meals')
        .upsert(mealRows, { onConflict: 'date,roommate_id' });
      if (error) throw new Error(error.message);
    }

    const settleRows = [];
    let importedSettlements = 0;
    if (legacyData?.settlement && typeof legacyData.settlement === 'object') {
      for (const [cycleKey, peopleMap] of Object.entries(legacyData.settlement)) {
        if (!/^\d{4}-\d{2}$/.test(cycleKey) || !peopleMap) continue;
        for (const [name, paid] of Object.entries(peopleMap)) {
          const rid = byName.get(name.toLowerCase());
          if (!rid) continue;
          settleRows.push({
            cycle_key: cycleKey,
            roommate_id: rid,
            paid: Boolean(paid),
            paid_at: paid ? now : null,
            updated_by: actor.displayName,
          });
          importedSettlements += 1;
        }
      }
    }

    if (settleRows.length > 0) {
      const { error } = await supabase
        .from('room_settlements')
        .upsert(settleRows, { onConflict: 'cycle_key,roommate_id' });
      if (error) throw new Error(error.message);
    }

    logAuditAsync(
      actor.displayName,
      'Imported browser data',
      `${importedDays} days, ${importedSettlements} settlement records`
    );

    const snapshot = await this.getLedger();
    return { importedDays, importedSettlements, snapshot };
  },
};
