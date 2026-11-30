import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || "");

  // One-time initial bootstrap only when room_admins is empty
  if (action === "bootstrap") {
    const { count, error: countErr } = await supabaseAdmin
      .from("room_admins")
      .select("id", { count: "exact", head: true });

    if (countErr) return json({ error: countErr.message }, 500);
    if ((count ?? 0) > 0) {
      return json({ ok: true, alreadyInitialized: true });
    }

    const email = "shahid@room-ledger.local";
    const { data: existingList } = await supabaseAdmin.auth.admin.listUsers();
    let userId = existingList?.users?.find((u) => u.email === email)?.id;

    if (!userId) {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: "room1234",
        email_confirm: true,
      });
      if (createErr || !created.user) {
        return json({ error: createErr?.message || "Failed to create initial admin." }, 500);
      }
      userId = created.user.id;
    }

    const { error: insertErr } = await supabaseAdmin.from("room_admins").insert({
      user_id: userId,
      username: "shahid",
      display_name: "Shahid",
      role: "owner",
    });

    if (insertErr) return json({ error: insertErr.message }, 500);
    return json({ ok: true, initialized: true });
  }

  // All other actions require an authenticated existing admin
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return json({ error: "Missing authorization token." }, 401);
  }

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData?.user) {
    return json({ error: "Invalid or expired session." }, 401);
  }

  const { data: callerAdmin, error: callerErr } = await supabaseAdmin
    .from("room_admins")
    .select("id, user_id, username, display_name, role")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (callerErr || !callerAdmin) {
    return json({ error: "Admin access required." }, 403);
  }

  if (action === "list") {
    const { data: admins, error } = await supabaseAdmin
      .from("room_admins")
      .select("id, user_id, username, display_name, role, created_at")
      .order("id", { ascending: true });
    if (error) return json({ error: error.message }, 500);
    return json({ admins });
  }

  if (action === "create") {
    const username = String(body?.username || "").trim().toLowerCase();
    const displayName = String(body?.displayName || "").trim();
    const password = String(body?.password || "");

    if (!/^[a-z0-9_.-]{2,32}$/.test(username)) {
      return json({ error: "Username must be 2–32 lowercase letters, numbers, or _ . -" }, 400);
    }
    if (!displayName) {
      return json({ error: "Display name is required." }, 400);
    }
    if (password.length < 6) {
      return json({ error: "Passcode must be at least 6 characters." }, 400);
    }

    const { data: dup } = await supabaseAdmin
      .from("room_admins")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (dup) {
      return json({ error: "An admin with that username already exists." }, 409);
    }

    const email = `${username}@room-ledger.local`;
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (createErr || !created.user) {
      return json({ error: createErr?.message || "Failed to create admin user." }, 400);
    }

    const { error: insertErr } = await supabaseAdmin.from("room_admins").insert({
      user_id: created.user.id,
      username,
      display_name: displayName,
      role: "admin",
    });
    if (insertErr) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      return json({ error: insertErr.message }, 500);
    }

    await supabaseAdmin.from("room_audit_log").insert({
      actor: callerAdmin.display_name,
      action: "Added admin",
      details: `${displayName} (@${username})`,
    });

    const { data: admins } = await supabaseAdmin
      .from("room_admins")
      .select("id, user_id, username, display_name, role, created_at")
      .order("id", { ascending: true });
    return json({ admins });
  }

  if (action === "delete") {
    const targetId = Number(body?.id);
    if (!Number.isInteger(targetId)) {
      return json({ error: "Invalid admin id." }, 400);
    }
    if (targetId === callerAdmin.id) {
      return json({ error: "You cannot remove your own active admin account." }, 400);
    }

    const { data: target } = await supabaseAdmin
      .from("room_admins")
      .select("id, user_id, username, display_name")
      .eq("id", targetId)
      .maybeSingle();
    if (!target) {
      return json({ error: "Admin not found." }, 404);
    }

    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(target.user_id);
    if (delErr) return json({ error: delErr.message }, 500);

    await supabaseAdmin.from("room_audit_log").insert({
      actor: callerAdmin.display_name,
      action: "Removed admin",
      details: `${target.display_name} (@${target.username})`,
    });

    const { data: admins } = await supabaseAdmin
      .from("room_admins")
      .select("id, user_id, username, display_name, role, created_at")
      .order("id", { ascending: true });
    return json({ admins });
  }

  if (action === "change-password") {
    const newPassword = String(body?.newPassword || "");
    if (newPassword.length < 6) {
      return json({ error: "New passcode must be at least 6 characters." }, 400);
    }

    const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(callerAdmin.user_id, {
      password: newPassword,
    });
    if (updErr) return json({ error: updErr.message }, 400);

    await supabaseAdmin
      .from("room_settings")
      .upsert({ key: "default_pin_active", value: "false" }, { onConflict: "key" });

    await supabaseAdmin.from("room_audit_log").insert({
      actor: callerAdmin.display_name,
      action: "Changed passcode",
      details: "Updated personal admin credentials",
    });

    return json({ ok: true });
  }

  return json({ error: "Unknown action." }, 400);
});
