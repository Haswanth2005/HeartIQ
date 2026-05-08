import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Search, Star, MessageSquare, Phone, Calendar, X, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { getOrCreateConversation } from "@/hooks/useConversations";
import { toast } from "sonner";

type Doc = {
  id: string;
  user_id?: string | null;
  display_name: string;
  specialty: string;
  consultation_fee: number | null;
  available: boolean;
  bio: string | null;
  years_experience: number | null;
  rating?: number;
  is_real: boolean;
};

const FILTERS = ["All", "Cardiologist", "General Physician", "Emergency", "Available Now"] as const;

const TIME_SLOTS = [
  "08:00", "09:00", "10:00", "11:00",
  "12:00", "13:00", "14:00", "15:00",
  "16:00", "17:00", "18:00", "19:00",
];

// ── Booking Modal ────────────────────────────────────────────────────────────
const BookingModal = ({
  doctor,
  onClose,
  onBooked,
}: {
  doctor: Doc;
  onClose: () => void;
  onBooked: () => void;
}) => {
  const { user } = useAuth();
  const [today] = useState(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0); return d;
  });
  const [viewMonth, setViewMonth] = useState(() => new Date(today));
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Build calendar grid for current viewMonth
  const calendarDays = (() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = Array(firstDay).fill(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    return cells;
  })();

  const shiftMonth = (n: number) => {
    setViewMonth(prev => {
      const d = new Date(prev);
      d.setMonth(d.getMonth() + n);
      return d;
    });
    setSelectedDate(null);
    setSelectedSlot(null);
  };

  const isPast = (d: Date) => d < today;

  const handleBook = async () => {
    if (!user || !selectedDate || !selectedSlot) return;
    setLoading(true);
    const [h, m] = selectedSlot.split(":").map(Number);
    const when = new Date(selectedDate);
    when.setHours(h, m, 0, 0);

    const { error } = await supabase.from("consultations").insert({
      user_id: user.id,
      doctor_name: doctor.display_name,
      specialty: doctor.specialty,
      scheduled_at: when.toISOString(),
      status: "scheduled",
    });
    if (error) { setLoading(false); toast.error("Booking failed"); return; }

    // Notify the doctor (only if real account)
    if (doctor.user_id) {
      const whenStr = when.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
      await supabase.from("notifications").insert({
        user_id: doctor.user_id,
        type: "appointment_booked",
        title: "New appointment booked",
        body: `A patient has booked a consultation with you on ${whenStr}.`,
        related_id: null,
      });
    }

    setLoading(false);
    toast.success(`Booked with ${doctor.display_name} on ${when.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`);
    onBooked();
    onClose();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 grid place-items-center bg-background/80 backdrop-blur-xl p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 8 }}
          transition={{ type: "spring", stiffness: 300, damping: 28 }}
          onClick={e => e.stopPropagation()}
          className="glass rounded-3xl w-full max-w-md p-6 relative"
        >
          {/* Header */}
          <button onClick={onClose} className="absolute top-5 right-5 text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
          <p className="text-xs text-secondary font-mono uppercase tracking-widest mb-1">Book Appointment</p>
          <h2 className="font-display text-2xl mb-1">{doctor.display_name}</h2>
          <p className="text-xs text-muted-foreground mb-5">{doctor.specialty}{doctor.consultation_fee ? ` · $${doctor.consultation_fee}` : ""}</p>

          {/* Calendar */}
          <div className="mb-5">
            <div className="flex items-center justify-between mb-3">
              <button onClick={() => shiftMonth(-1)} className="h-8 w-8 rounded-full glass-strong grid place-items-center hover:bg-white/10 transition">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-mono">
                {viewMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
              </span>
              <button onClick={() => shiftMonth(1)} className="h-8 w-8 rounded-full glass-strong grid place-items-center hover:bg-white/10 transition">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center mb-1">
              {["Su","Mo","Tu","We","Th","Fr","Sa"].map(d => (
                <div key={d} className="text-[10px] font-mono text-muted-foreground py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {calendarDays.map((day, i) => {
                if (!day) return <div key={`empty-${i}`} />;
                const past = isPast(day);
                const selected = selectedDate?.toDateString() === day.toDateString();
                return (
                  <button
                    key={day.toISOString()}
                    disabled={past}
                    onClick={() => { setSelectedDate(day); setSelectedSlot(null); }}
                    className={`h-9 w-full rounded-xl text-sm font-mono transition
                      ${past ? "text-muted-foreground/30 cursor-not-allowed" : "hover:bg-white/10"}
                      ${selected ? "bg-secondary text-secondary-foreground font-bold" : ""}
                    `}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Slots */}
          {selectedDate && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest mb-2">Pick a time</p>
              <div className="grid grid-cols-4 gap-2 mb-5">
                {TIME_SLOTS.map(slot => (
                  <button
                    key={slot}
                    onClick={() => setSelectedSlot(slot)}
                    className={`py-2 rounded-xl text-xs font-mono border transition
                      ${selectedSlot === slot
                        ? "bg-secondary text-secondary-foreground border-secondary"
                        : "border-white/10 hover:border-white/30 hover:bg-white/5"
                      }
                    `}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          <Button
            variant="hero"
            className="w-full"
            disabled={!selectedDate || !selectedSlot || loading}
            onClick={handleBook}
          >
            {loading ? "Booking…" : selectedDate && selectedSlot
              ? `Confirm — ${selectedDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })} at ${selectedSlot}`
              : "Select a date & time"}
          </Button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

// ── Main Page ────────────────────────────────────────────────────────────────
const Consult = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<typeof FILTERS[number]>("All");
  const [bookingDoctor, setBookingDoctor] = useState<Doc | null>(null);

  useEffect(() => {
    const load = async () => {
      const [{ data: real }, { data: mock }] = await Promise.all([
        supabase.from("profiles").select("id, user_id, display_name, specialty, consultation_fee, available, bio, years_experience").eq("role", "doctor").eq("is_verified", true),
        supabase.from("mock_doctors").select("*"),
      ]);
      const realMapped: Doc[] = (real ?? []).map((d: any) => ({ ...d, rating: 4.8, is_real: true }));
      const mockMapped: Doc[] = (mock ?? []).map((d: any) => ({ ...d, user_id: null, is_real: false, rating: d.rating ?? 4.8 }));
      setDocs([...realMapped, ...mockMapped]);
    };
    load();
  }, []);

  const filtered = docs.filter((d) => {
    if (q && !`${d.display_name} ${d.specialty}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === "All") return true;
    if (filter === "Available Now") return d.available;
    return d.specialty === filter;
  });

  const onChat = async (d: Doc) => {
    if (!user) return;
    if (!d.is_real || !d.user_id) {
      toast.info("This is a demo doctor profile. Real chat requires a registered clinician account.");
      return;
    }
    const cid = await getOrCreateConversation(user.id, d.user_id);
    if (cid) navigate(`/chat?c=${cid}`);
  };

  const onCall = async (d: Doc) => {
    if (!user) return;
    if (!d.is_real || !d.user_id) {
      toast.info("Demo doctor — video call needs a real clinician account.");
      return;
    }
    const conversationId = await getOrCreateConversation(user.id, d.user_id);
    const { data, error } = await supabase
      .from("call_sessions")
      .insert({ initiator_id: user.id, receiver_id: d.user_id, status: "ringing", conversation_id: conversationId ?? null })
      .select("id").single();
    if (error) { toast.error("Could not start call"); return; }
    await supabase.from("notifications").insert({
      user_id: d.user_id, type: "incoming_call", title: "Incoming video call",
      body: "Tap to answer", related_id: (data as any).id,
    });
    navigate(`/call/${(data as any).id}`);
  };

  return (
    <div className="p-6 md:p-10 max-w-7xl mx-auto">
      <div className="mb-8">
        <p className="text-xs text-secondary font-mono tracking-widest uppercase mb-2">Consultations</p>
        <h1 className="font-display text-4xl">Talk to a cardiologist</h1>
      </div>

      <div className="relative mb-6 max-w-xl">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by specialty…" className="pl-10 h-12 bg-input/40 rounded-full" />
      </div>

      <div className="flex flex-wrap gap-2 mb-8">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-full text-xs font-mono transition border ${
              filter === f ? "bg-primary text-primary-foreground border-primary" : "bg-white/[0.03] border-white/10 text-muted-foreground hover:text-foreground"
            }`}>
            {f}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <p className="font-mono text-sm">No doctors match your filters.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((d, i) => (
            <motion.div key={d.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
              className="glass rounded-3xl p-6 hover:border-primary/30 transition">
              <div className="flex items-start gap-4 mb-4">
                <div className="relative">
                  <div className="h-14 w-14 rounded-2xl bg-gradient-coral grid place-items-center font-display text-xl text-white">
                    {d.display_name.split(" ").slice(-1)[0][0]}
                  </div>
                  <span className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-background ${d.available ? "bg-success" : "bg-muted"}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-lg leading-tight">{d.display_name}</div>
                  <div className="text-xs text-muted-foreground">{d.specialty}</div>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground font-mono mb-4">
                <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-warning text-warning" /> {d.rating ?? 4.8}</span>
                {d.years_experience && <><span>·</span><span>{d.years_experience} yrs</span></>}
                {d.consultation_fee && <><span>·</span><span className="text-secondary">${d.consultation_fee}</span></>}
              </div>
              {d.bio && <p className="text-xs text-muted-foreground mb-4 line-clamp-2">{d.bio}</p>}
              <div className="grid grid-cols-3 gap-2">
                <Button variant="ghost" size="sm" onClick={() => onChat(d)}><MessageSquare className="h-3 w-3" /></Button>
                <Button variant="ghost" size="sm" onClick={() => onCall(d)}><Phone className="h-3 w-3" /></Button>
                <Button variant="hero" size="sm" onClick={() => setBookingDoctor(d)}><Calendar className="h-3 w-3" /></Button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {bookingDoctor && (
        <BookingModal
          doctor={bookingDoctor}
          onClose={() => setBookingDoctor(null)}
          onBooked={() => setBookingDoctor(null)}
        />
      )}
    </div>
  );
};

export default Consult;
