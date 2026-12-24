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

