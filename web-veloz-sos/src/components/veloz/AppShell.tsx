import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { firebaseServices, ensureUser } from "@/lib/firebase";
import { type Profile, type Tenant } from "@/lib/supabase";
import { Console } from "./Console";
import { DriverSos } from "./DriverSos";
import { Btn, inputCls, labelCls, LogoFull } from "./ui";

const PILOT_OWNER = (
  (import.meta as any).env?.VITE_PILOT_OWNER_EMAIL || "velozos2026@gmail.com"
).toLowerCase();

export function AppShell({ mode }: { mode: "console" | "driver" }) {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [loading, setLoading] = useState(true);
  const [integ] = useState({ stripe: false, twilio: false });
  const [form, setForm] = useState({
    email: "",
    password: "",
    name: "",
    company: "",
    phone: "",
    truckClass: "class7_8_semi",
    vehicleType: "light_pickup",
    hasTrailer: false,
  });
  const [kind, setKind] = useState<
    "signin" | "commercial" | "commercial_driver" | "consumer_driver" | "invite"
  >("signin");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const params = new URLSearchParams(
    typeof location !== "undefined" ? location.search : ""
  );
  const inviteToken = params.get("invite") || "";
  const guestParam = params.get("guest") === "1";

  useEffect(() => {
    if (inviteToken) setKind("invite");
  }, [inviteToken]);

  async function refresh(u: any) {
    setUser(u || null);
    if (!u) {
      setProfile(null);
      setTenant(null);
      setLoading(false);
      return;
    }
    try {
      const { db } = firebaseServices();
      const ref = doc(db, "sos_profiles", u.uid);
      const snap = await getDoc(ref);
      const isOwner = (u.email || "").toLowerCase() === PILOT_OWNER;

      if (snap.exists()) {
        const p = { id: u.uid, ...snap.data() } as Profile;
        if (isOwner && p.role !== "super_admin") {
          p.role = "super_admin";
          await setDoc(ref, { role: "super_admin" }, { merge: true });
        }
        setProfile(p);
      } else if (isOwner) {
        const ownerProfile: Profile = {
          id: u.uid,
          email: u.email,
          display_name: u.displayName || "HQ Owner",
          role: "super_admin",
          tenant_id: null,
          vendor_id: null,
          patrol_unit_id: null,
          email_verified: true,
        };
        await setDoc(ref, {
          ...ownerProfile,
          created_at: serverTimestamp(),
        });
        setProfile(ownerProfile);
      } else {
        setProfile(null);
      }
      setTenant(null);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const { auth } = firebaseServices();
    const unsub = onAuthStateChanged(auth, (u) => {
      refresh(u);
    });
    return () => unsub();
  }, []);

  async function submit(e: any) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const { auth, db } = firebaseServices();
      if (kind === "signin") {
        await signInWithEmailAndPassword(
          auth,
          form.email.trim(),
          form.password
        );
      } else {
        const cred = await createUserWithEmailAndPassword(
          auth,
          form.email.trim(),
          form.password
        );
        if (form.name) {
          await updateProfile(cred.user, { displayName: form.name });
        }
        const isOwner = form.email.trim().toLowerCase() === PILOT_OWNER;
        const assignedRole = isOwner
          ? "super_admin"
          : kind === "commercial"
          ? "dispatcher"
          : kind === "commercial_driver"
          ? "commercial_driver"
          : kind === "consumer_driver"
          ? "consumer_driver"
          : "dispatcher";

        const newProfile: any = {
          id: cred.user.uid,
          email: cred.user.email,
          display_name: form.name || cred.user.email,
          role: assignedRole,
          company_name: form.company || null,
          phone: form.phone || null,
          truck_class: form.truckClass || null,
          vehicle_type: form.vehicleType || null,
          has_trailer: form.hasTrailer,
          tenant_id: null,
          vendor_id: null,
          patrol_unit_id: null,
          email_verified: false,
          created_at: serverTimestamp(),
        };
        await setDoc(doc(db, "sos_profiles", cred.user.uid), newProfile);
        await refresh(cred.user);
      }
    } catch (e: any) {
      const msg = e?.message || "Authentication failed";
      setErr(msg.replace("Firebase: ", ""));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const { auth } = firebaseServices();
    await fbSignOut(auth);
    setUser(null);
    setProfile(null);
  }

  async function setupSuper() {
    if (!user) return;
    setErr("");
    setBusy(true);
    try {
      const { db } = firebaseServices();
      const superProfile: Profile = {
        id: user.uid,
        email: user.email,
        display_name: form.name || user.displayName || "HQ Admin",
        role: "super_admin",
        tenant_id: null,
        vendor_id: null,
        patrol_unit_id: null,
        email_verified: true,
      };
      await setDoc(doc(db, "sos_profiles", user.uid), {
        ...superProfile,
        created_at: serverTimestamp(),
      });
      await refresh(user);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    if (!confirm("Delete your account and profile? This cannot be undone."))
      return;
    try {
      const { auth } = firebaseServices();
      if (auth.currentUser) await auth.currentUser.delete();
      setUser(null);
      setProfile(null);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  const DEV_SWITCHER =
    ((import.meta as any).env?.VITE_DEV_ROLE_SWITCHER) !== "false";

  async function devLogin(role: string, path: string) {
    setErr("");
    setBusy(true);
    try {
      const u = await ensureUser();
      const { db } = firebaseServices();
      const demoProfile: Profile = {
        id: u.uid,
        email: u.email || `${role}@velozos.com`,
        display_name:
          role === "super_admin"
            ? "HQ Command (Demo)"
            : role === "state_admin"
            ? "Nevada DOT (Demo)"
            : role === "county_admin"
            ? "Clark County (Demo)"
            : "Demo Fleet Dispatcher",
        role: role as any,
        tenant_id: null,
        vendor_id: null,
        patrol_unit_id: null,
        email_verified: true,
      };
      await setDoc(
        doc(db, "sos_profiles", u.uid),
        { ...demoProfile, updated_at: serverTimestamp() },
        { merge: true }
      );
      setUser(u);
      setProfile(demoProfile);
      if (path && typeof window !== "undefined" && path !== window.location.pathname) {
        window.history.pushState({}, "", path);
      }
    } catch (e: any) {
      setErr(e?.message || "Demo sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return (
      <div className="min-h-screen bg-[#F3F5F9] flex items-center justify-center">
        <img src="/icon.png" className="h-16 w-16 rounded-xl" alt="Veloz SOS" />
      </div>
    );

  if (!user || !profile) {
    if (mode === "driver" && guestParam)
      return (
        <DriverSos
          profile={
            {
              id: "",
              email: null,
              display_name: null,
              role: "consumer_driver",
              tenant_id: null,
              vendor_id: null,
              patrol_unit_id: null,
              email_verified: false,
            } as Profile
          }
          onSignOut={async () => {}}
          guest
        />
      );
    return (
      <div className="min-h-screen bg-[#0F172A] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="flex justify-center">
            <LogoFull className="w-64 max-w-full" />
          </div>
          <form
            onSubmit={submit}
            className="bg-white rounded-lg shadow-xl p-6 mt-6 space-y-3"
          >
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              {kind === "commercial"
                ? "Register your carrier — $0/month"
                : kind === "commercial_driver"
                ? "Truck driver — free sign-up"
                : kind === "consumer_driver"
                ? "Regular driver — free sign-up"
                : kind === "invite"
                ? "Accept your invitation"
                : "Sign in to Veloz SOS"}
            </h1>
            <p className="text-xs text-slate-400">
              Nobody can sign themselves up as HQ, state or county. Those
              accounts are invite-only.
            </p>
            {err && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-2">
                {err}
              </p>
            )}
            {kind !== "signin" && (
              <>
                <div>
                  <label className={labelCls}>Your name</label>
                  <input
                    className={inputCls}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                {kind === "commercial" && (
                  <div>
                    <label className={labelCls}>Company name</label>
                    <input
                      className={inputCls}
                      value={form.company}
                      onChange={(e) =>
                        setForm({ ...form, company: e.target.value })
                      }
                      required
                    />
                  </div>
                )}
                {(kind === "commercial_driver" ||
                  kind === "consumer_driver") && (
                  <>
                    <div>
                      <label className={labelCls}>Phone</label>
                      <input
                        className={inputCls}
                        type="tel"
                        value={form.phone}
                        onChange={(e) =>
                          setForm({ ...form, phone: e.target.value })
                        }
                        required
                        placeholder="For dispatch texts/calls"
                      />
                    </div>
                    {kind === "commercial_driver" && (
                      <>
                        <div>
                          <label className={labelCls}>Truck class</label>
                          <select
                            className={inputCls}
                            value={form.truckClass}
                            onChange={(e) =>
                              setForm({ ...form, truckClass: e.target.value })
                            }
                          >
                            <option value="class3_5_dually_hotshot">
                              Class 3–5 Dually / Hotshot
                            </option>
                            <option value="box_truck">Box Truck</option>
                            <option value="class7_8_semi">
                              Class 7–8 Semi
                            </option>
                          </select>
                        </div>
                        <label className="flex items-center gap-2 text-sm font-medium">
                          <input
                            type="checkbox"
                            checked={form.hasTrailer}
                            onChange={(e) =>
                              setForm({ ...form, hasTrailer: e.target.checked })
                            }
                          />{" "}
                          Usually pulling a trailer
                        </label>
                        <p className="text-[11px] text-slate-400">
                          Optional card on file for the $150 flat commercial SOS
                          dispatch — Stripe is not connected yet, so no card is
                          taken or charged today.
                        </p>
                      </>
                    )}
                    {kind === "consumer_driver" && (
                      <>
                        <div>
                          <label className={labelCls}>Vehicle</label>
                          <select
                            className={inputCls}
                            value={form.vehicleType}
                            onChange={(e) =>
                              setForm({ ...form, vehicleType: e.target.value })
                            }
                          >
                            <option value="car">Car</option>
                            <option value="suv">SUV</option>
                            <option value="light_pickup">Light Pickup</option>
                          </select>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Free nationwide roadside SOS. Dispatch is a $45
                          passenger / $150 commercial coordination fee (or state
                          corridor assistance) — charged only once payments are
                          connected.
                        </p>
                      </>
                    )}
                  </>
                )}
              </>
            )}
            <div>
              <label className={labelCls}>Email</label>
              <input
                className={inputCls}
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label className={labelCls}>Password</label>
              <input
                className={inputCls}
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>
            <p className="text-[11px] text-slate-400">
              Accounts are invite-only — HQ emails each one-time link.
            </p>
            <Btn type="submit" className="w-full py-2.5" disabled={busy}>
              {busy
                ? "Please wait…"
                : kind === "signin"
                ? "Sign in"
                : kind === "commercial"
                ? "Create carrier account"
                : kind === "commercial_driver"
                ? "Create driver account — free"
                : kind === "consumer_driver"
                ? "Create driver account — free"
                : "Accept invite & create account"}
            </Btn>
            {kind === "signin" && (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setKind("commercial_driver")}
                  className="w-full bg-[#0F172A] text-white rounded-md py-2.5 font-semibold"
                >
                  I'm a truck driver (owner-operator) — sign up free
                </button>
                <button
                  type="button"
                  onClick={() => setKind("consumer_driver")}
                  className="w-full bg-white border-2 border-[#0F172A] text-[#0F172A] rounded-md py-2.5 font-semibold"
                >
                  I'm a regular driver — sign up free
                </button>
                <a
                  href="/driver?guest=1"
                  className="block w-full text-center bg-[#EF4444] text-white rounded-md py-2.5 font-bold"
                >
                  Quick Guest SOS — stranded now?
                </a>
                <p className="text-[11px] text-slate-400 text-center">
                  Guest SOS needs only a phone number (SMS verification isn't
                  connected yet, so the number shows as unverified).
                </p>
              </div>
            )}
            <div className="flex justify-between text-sm pt-1">
              <button
                type="button"
                className="text-[#2563EB] font-semibold"
                onClick={() =>
                  setKind(kind === "signin" ? "commercial" : "signin")
                }
              >
                {kind === "signin"
                  ? "New carrier? Register free"
                  : "Back to sign in"}
              </button>
              {kind === "signin" && (
                <a
                  href="/register-vendor"
                  className="text-[#2563EB] font-semibold"
                >
                  Register a tow shop →
                </a>
              )}
            </div>
            {user && !profile && (
              <div className="border-t pt-3">
                <p className="text-xs text-slate-500">
                  Signed in but no profile yet. First time only:
                </p>
                <Btn color="navy" className="w-full mt-2" onClick={setupSuper}>
                  Create first HQ admin (one-time)
                </Btn>
              </div>
            )}
          </form>
          {DEV_SWITCHER && (
            <details
              open
              className="mt-4 bg-white/5 border border-white/15 rounded-lg text-slate-200"
            >
              <summary className="px-4 py-2.5 text-xs font-bold cursor-pointer select-none">
                Founder / Dev Role Switcher — demo logins (set
                VITE_DEV_ROLE_SWITCHER=false before launch)
              </summary>
              <div className="px-4 pb-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => devLogin("super_admin", "/")}
                  className="bg-[#EF4444] text-white rounded-md py-2 px-3 text-sm font-semibold text-left"
                >
                  HQ Command Center
                  <br />
                  <span className="text-[11px] font-normal opacity-80">
                    super_admin · full access
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => devLogin("state_admin", "/")}
                  className="bg-[#2563EB] text-white rounded-md py-2 px-3 text-sm font-semibold text-left"
                >
                  State Master Console
                  <br />
                  <span className="text-[11px] font-normal opacity-80">
                    state_admin · Nevada DOT
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => devLogin("county_admin", "/")}
                  className="bg-white text-[#0F172A] rounded-md py-2 px-3 text-sm font-semibold text-left"
                >
                  County Sub-Tenant
                  <br />
                  <span className="text-[11px] font-normal opacity-80">
                    county_admin · Clark County
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => devLogin("dispatcher", "/")}
                  className="bg-white/10 border border-white/25 text-white rounded-md py-2 px-3 text-sm font-semibold text-left"
                >
                  Commercial Carrier Dispatcher
                  <br />
                  <span className="text-[11px] font-normal opacity-80">
                    dispatcher · Demo Fleet
                  </span>
                </button>
                <p className="sm:col-span-2 text-[11px] text-slate-400">
                  One-click Firebase sign-in to demo roles. Set
                  VITE_DEV_ROLE_SWITCHER=false in Vercel before public launch.
                </p>
              </div>
            </details>
          )}
          {user && (
            <p className="text-center text-slate-300 text-xs mt-4">
              Signed in as {user.email} without a profile — choose “Create first
              HQ admin” above if no HQ admin exists yet, otherwise ask HQ for an
              invite.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (
    profile.role === "driver" ||
    profile.role === "commercial_driver" ||
    profile.role === "consumer_driver"
  )
    return <DriverSos profile={profile} onSignOut={signOut} />;
  if (mode === "driver")
    return <DriverSos profile={profile} onSignOut={signOut} />;
  return (
    <div>
      <Console
        profile={profile}
        tenant={tenant}
        integrations={integ}
        onSignOut={signOut}
      />
      <footer className="max-w-7xl mx-auto px-4 pb-8 flex gap-4 text-xs text-slate-400">
        <span>
          Veloz SOS · {integ.stripe ? "Stripe connected" : "Stripe not connected"}{" "}
          · {integ.twilio ? "Twilio connected" : "Texting not connected"}
        </span>
        <button className="underline" onClick={deleteAccount}>
          Delete my account
        </button>
        <span>
          Drivers:{" "}
          <a className="underline" href="/driver">
            Driver SOS page
          </a>
        </span>
      </footer>
    </div>
  );
}


