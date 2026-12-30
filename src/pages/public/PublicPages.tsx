import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api } from '../../services/api';
import { Button, Card, EmptyState, SafeImage } from '../../components/ui/Primitives';

interface TrainerItem {
  user_id: string;
  name: string;
  specialization: string;
  experience_years: number;
  certifications: string;
  bio: string;
  avatar_url: string;
  hourly_rate_inr: number;
  availability: Array<{ day: string; start: string; end: string }>;
}

const HERO_IMG = '/src/assets/images/hero_fittrack_gym_1798510591652.jpg';
const ABOUT_IMG = '/src/assets/images/about_training_floor_1798510592182.jpg';
const STRENGTH_IMG = '/src/assets/images/exercise_strength_1798510592524.jpg';

export function LandingPage() {
  const [trainers, setTrainers] = useState<TrainerItem[]>([]);

  useEffect(() => {
    api.get('/trainers').then((r) => setTrainers(r.data.trainers || [])).catch(() => {});
  }, []);

  return (
    <div>
      {/* Hero section: dominant architectural photography with scrim */}
      <section className="relative bg-[#111111] text-white overflow-hidden">
        <div className="relative min-h-[540px] lg:min-h-[600px] flex items-end">
          <SafeImage
            src={HERO_IMG}
            alt="FitTrack main strength and conditioning floor"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/30" />
          <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 py-16 sm:py-20">
            <p className="text-xs font-medium tracking-wide text-[#C6FF00] mb-3">
              FitTrack Performance Club
            </p>
            <h1
              className="font-display font-extrabold tracking-tight text-white max-w-3xl leading-[1.06]"
              style={{ fontSize: 'clamp(2.35rem, 4.8vw, 3.85rem)', textWrap: 'balance' }}
            >
              Built for disciplined training and clear gym operations.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-neutral-200 max-w-xl leading-relaxed">
              Manage QR check-ins, structured workout plans, nutrition logs, progress metrics, and trainer appointments from one platform.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/register">
                <Button size="lg">
                  Create Member Account
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link
                to="/trainers"
                className="text-sm font-medium text-white underline underline-offset-4 hover:text-[#C6FF00] transition-colors"
              >
                Meet Our Trainers
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Core capabilities: asymmetric split */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#111111] dark:text-white">
                Train with structure. Track every milestone.
              </h2>
              <p className="mt-3 text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-lg">
                From your first session to long-term strength goals, FitTrack brings coaching, workouts, nutrition, and attendance together so you can stay focused on showing up.
              </p>
            </div>

            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border-t border-b border-neutral-200 dark:border-neutral-800">
              {[
                ['01. Contactless QR Attendance', 'Each member receives a unique QR pass for fast front-desk check-in and check-out tracking.'],
                ['02. Structured Workouts & Nutrition', 'Coaches assign weekly splits from the exercise library and daily macro-tracked meal plans.'],
                ['03. Body Composition & BMI Logs', 'Track weight, measurements, body fat, and BMI trends over time with clear screening notes.'],
                ['04. Trainer Appointment Scheduling', 'Book one-on-one coaching, form assessments, and program reviews without scheduling conflicts.'],
              ].map(([title, desc]) => (
                <div key={title} className="py-4">
                  <h3 className="text-sm font-semibold text-[#111111] dark:text-white">{title}</h3>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[360px] rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800">
              <SafeImage
                src={ABOUT_IMG}
                alt="Conditioning turf lane and Olympic barbells at FitTrack"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Coaching team preview */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#111111] dark:text-white">
              Coaching Team
            </h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              Certified trainers added directly by gym administration.
            </p>
          </div>
          <Link to="/trainers" className="text-sm font-medium underline underline-offset-4">
            Open directory
          </Link>
        </div>

        {trainers.length === 0 ? (
          <EmptyState
            title="No trainer profiles published yet"
            description="Once the gym administrator sets up their account and registers trainers, their profiles, specializations, and schedules appear here automatically."
            action={
              <Link to="/login">
                <Button variant="secondary">Go to Login & Setup</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trainers.slice(0, 3).map((t) => (
              <Card key={t.user_id} className="overflow-hidden flex flex-col">
                <div className="aspect-square bg-neutral-900 overflow-hidden">
                  <SafeImage
                    src={t.avatar_url}
                    alt={t.name}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="p-5">
                  <h3 className="font-display text-lg font-bold text-[#111111] dark:text-white">
                    {t.name}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                    {t.specialization} · {t.experience_years} yrs exp
                  </p>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-3 line-clamp-2">
                    {t.bio || t.certifications || 'Strength & conditioning specialist.'}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 space-y-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">About FitTrack</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-[#111111] dark:text-white">
            Precision equipment, structured coaching, honest records.
          </h1>
          <p className="mt-4 text-neutral-600 dark:text-neutral-400 leading-relaxed">
            FitTrack was built to replace disconnected gym notebooks and manual attendance sheets with a single reliable platform. Whether you are tracking your first barbell squat, coaching twenty athletes, or overseeing daily gym activity, every number stays accurate and accessible.
          </p>
          <div className="mt-8">
            <Link to="/register">
              <Button size="lg">Get Started</Button>
            </Link>
          </div>
        </div>
        <div className="lg:col-span-6">
          <div className="rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 h-full min-h-[320px]">
            <SafeImage
              src={STRENGTH_IMG}
              alt="Calibrated barbell plates and knurled dumbbell"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            title: 'Strength & Hypertrophy Floor',
            text: 'Competition racks, calibrated bumper plates, dumbbell racks up to 50 kg, and dual cable stations organized for uninterrupted flow.',
          },
          {
            title: 'Conditioning Turf Lane',
            text: 'Dedicated indoor sled track with kettlebells, rowing ergometers, and recovery mats designed for structured metabolic blocks.',
          },
          {
            title: 'Integrated Digital Coaching',
            text: 'Every member receives QR access, workout schedules, daily macro logging, progress graphs, and direct trainer appointment booking.',
          },
        ].map((item) => (
          <Card key={item.title} className="p-6">
            <h2 className="font-display text-lg font-bold text-[#111111] dark:text-white">
              {item.title}
            </h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {item.text}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function PublicTrainersPage() {
  const [trainers, setTrainers] = useState<TrainerItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/trainers')
      .then((r) => setTrainers(r.data.trainers || []))
      .catch(() => setTrainers([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16">
      <div className="max-w-2xl mb-12">
        <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#111111] dark:text-white">
          Trainer Directory
        </h1>
        <p className="mt-3 text-neutral-600 dark:text-neutral-400">
          Review coach specializations, certifications, and weekly availability. Sign in as a member to book personal training sessions.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 rounded-xl bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
          ))}
        </div>
      ) : trainers.length === 0 ? (
        <EmptyState
          title="No trainers listed yet"
          description="Administrators can add trainers from the Admin → Trainers workspace."
          action={
            <Link to="/login">
              <Button variant="secondary">Sign In</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {trainers.map((t) => (
            <Card key={t.user_id} className="overflow-hidden flex flex-col">
              <div className="aspect-square bg-neutral-900 overflow-hidden">
                <SafeImage
                  src={t.avatar_url}
                  alt={t.name}
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <h2 className="font-display text-xl font-bold text-[#111111] dark:text-white">
                  {t.name}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  {t.specialization} · {t.experience_years} yrs experience
                </p>
                {t.certifications && (
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-2">
                    {t.certifications}
                  </p>
                )}
                <p className="text-sm text-neutral-700 dark:text-neutral-300 mt-3 flex-1">
                  {t.bio || 'Dedicated to progressive training and sustainable nutrition.'}
                </p>
                {t.availability.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400 space-y-1">
                    {t.availability.slice(0, 3).map((slot, idx) => (
                      <div key={idx} className="flex justify-between font-mono tabular-nums">
                        <span>{slot.day}</span>
                        <span>{slot.start} – {slot.end}</span>
                      </div>
                    ))}
                  </div>
                )}
                <Link to="/member/appointments" className="mt-5 block">
                  <Button variant="outline" className="w-full">
                    Book Session
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
