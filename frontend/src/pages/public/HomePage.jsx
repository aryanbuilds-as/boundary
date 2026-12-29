import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Radio, Trophy, ArrowRight, Calendar } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { MatchCard } from '../../components/match/MatchCard.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { formatDate } from '../../utils/format.js';

export function HomePage() {
  const [matches, setMatches] = useState([]);
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [mRes, tRes] = await Promise.all([api.get('/matches'), api.get('/tournaments')]);
      setMatches(mRes.data.data.matches || []);
      setTournaments(tRes.data.data.tournaments || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const liveMatches = matches.filter((m) => m.status === 'LIVE' || m.status === 'INNINGS_BREAK');
  const upcomingMatches = matches.filter((m) => m.status === 'SCHEDULED').slice(0, 4);
  const recentResults = matches.filter((m) => m.status === 'COMPLETED').slice(0, 4);

  return (
    <PublicLayout>
      <div className="space-y-8 sm:space-y-10">
        {/* Hero */}
        <section className="rounded-2xl border border-[#C4C6CF] bg-[#0F2544] px-4 py-7 text-white sm:px-10 sm:py-12">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] sm:text-xs font-semibold text-[#D6E3FF]">
              <Radio className="h-3.5 w-3.5 shrink-0 text-[#FFE4E6]" />
              Real-time scoring · Statistical MVP · Offline PWA
            </span>
            <h1 className="text-2xl leading-tight sm:text-5xl">Follow every ball, run every tournament.</h1>
            <p className="text-sm text-[#D6E3FF] sm:text-base">
              Organize local leagues and championships with role-scoped administration, ball-by-ball offline scoring, live public scorecards, and automatic Man of the Match awards.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1 sm:gap-3 sm:pt-2">
              <Link to="/admin/matches/new" className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg bg-[#076C50] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#05523D] sm:px-5">
                Quick Match
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <Link to="/admin/tournaments/new" className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg bg-[#BE123C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9F1239] sm:px-5">
                Create Tournament
              </Link>
              <Link to="/live" className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 sm:px-5">
                View Live Matches
              </Link>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (search.trim()) navigate(`/tournaments?q=${encodeURIComponent(search.trim())}`);
              }}
              className="mt-4 flex max-w-md items-center gap-2 rounded-xl bg-white p-1.5"
            >
              <Search className="ml-2 h-4 w-4 shrink-0 text-[#44474E]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tournaments, teams..."
                className="min-w-0 flex-1 bg-transparent px-1 py-1.5 text-sm text-[#1B1B1E] placeholder-[#74777E] focus:outline-none"
              />
              <button type="submit" className="shrink-0 rounded-lg bg-[#0F2544] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer sm:px-3.5">
                Search
              </button>
            </form>
          </div>
        </section>

        <ErrorBanner message={error} onRetry={load} />

        {/* Live Matches */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-2xl text-[#0F2544]">Live matches</h2>
            <Link to="/live" className="text-sm font-semibold text-[#0F2544] hover:underline">See all</Link>
          </div>
          {loading ? (
            <LoadingSkeleton rows={2} />
          ) : liveMatches.length === 0 ? (
            <EmptyState
              icon={Radio}
              title="No live matches right now"
              description="Matches appear here automatically as soon as an authorized scorer starts an innings."
              action={
                <Link to="/tournaments" className="rounded-lg border border-[#C4C6CF] bg-white px-4 py-2 text-sm font-semibold text-[#0F2544] hover:bg-[#F5F3F6]">
                  Browse tournaments
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {liveMatches.map((m) => <MatchCard key={m._id} match={m} />)}
            </div>
          )}
        </section>

        {/* Upcoming & Results */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <section className="space-y-4">
            <h2 className="text-2xl text-[#0F2544]">Upcoming fixtures</h2>
            {loading ? <LoadingSkeleton rows={2} /> : upcomingMatches.length === 0 ? (
              <EmptyState icon={Calendar} title="No upcoming fixtures" description="Check back soon or schedule a match in your tournament." />
            ) : (
              <div className="space-y-3">{upcomingMatches.map((m) => <MatchCard key={m._id} match={m} />)}</div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl text-[#0F2544]">Recent results</h2>
            {loading ? <LoadingSkeleton rows={2} /> : recentResults.length === 0 ? (
              <EmptyState icon={Trophy} title="No completed matches yet" description="Finished matches show final scorecards and automatic Man of the Match awards." />
            ) : (
              <div className="space-y-3">{recentResults.map((m) => <MatchCard key={m._id} match={m} />)}</div>
            )}
          </section>
        </div>

        {/* Featured Tournaments */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl text-[#0F2544]">Featured tournaments</h2>
            <Link to="/tournaments" className="text-sm font-semibold text-[#0F2544] hover:underline">Directory</Link>
          </div>
          {loading ? (
            <LoadingSkeleton rows={2} />
          ) : tournaments.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No public tournaments yet"
              description="Register an account and create the first cricket tournament on Boundary."
              action={<Link to="/admin/tournaments/new" className="rounded-lg bg-[#0F2544] px-4 py-2 text-sm font-semibold text-white">Create Tournament</Link>}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {tournaments.slice(0, 6).map((t) => (
                <Link key={t._id} to={`/tournaments/${t.slug}`} className="block rounded-xl border border-[#C4C6CF] bg-white p-5 hover:border-[#0F2544]">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="rounded bg-[#EFEDF0] px-2 py-0.5 text-xs font-semibold text-[#0F2544]">{t.format}</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <h3 className="text-lg text-[#0F2544]">{t.name}</h3>
                  <p className="mt-1 text-xs text-[#44474E]">{t.location || 'Venue TBD'} · {formatDate(t.startDate)}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </PublicLayout>
  );
}
