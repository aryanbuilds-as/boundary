import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, Calendar, Settings, Calculator, Award, Target, Shield } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { getSocket } from '../../services/socket.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { MatchCard } from '../../components/match/MatchCard.jsx';
import { PointsTable } from '../../components/tables/PointsTable.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { formatDate, initials } from '../../utils/format.js';

export function TournamentDetailPage() {
  const { slug } = useParams();
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState(null);
  const [points, setPoints] = useState([]);
  const [pointsMeta, setPointsMeta] = useState({ tieBreakRules: ['POINTS', 'NRR'], lastUpdatedAt: null });
  const [leaderboards, setLeaderboards] = useState(null);
  const [lbTab, setLbTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/tournaments/${slug}`);
      const d = res.data.data;
      setData(d);
      const [ptRes, lbRes] = await Promise.all([
        api.get(`/tournaments/${d.tournament._id}/points-table`),
        api.get(`/tournaments/${d.tournament._id}/leaderboards`),
      ]);
      setPoints(ptRes.data.data.pointsTable || []);
      setPointsMeta({
        tieBreakRules: ptRes.data.data.tieBreakRules || d.tournament.tieBreakRules || ['POINTS', 'NRR'],
        lastUpdatedAt: ptRes.data.data.lastUpdatedAt || null,
      });
      setLeaderboards(lbRes.data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [slug]);

  useEffect(() => {
    const tid = data?.tournament?._id;
    if (!tid) return;
    const socket = getSocket();
    socket.emit('join:tournament', tid);
    const onLeaderboardUpdated = () => load();
    socket.on('leaderboard:updated', onLeaderboardUpdated);
    return () => {
      socket.emit('leave:tournament', tid);
      socket.off('leaderboard:updated', onLeaderboardUpdated);
    };
  }, [data?.tournament?._id]);

  if (loading) return <PublicLayout><LoadingSkeleton rows={4} /></PublicLayout>;
  if (error || !data) return <PublicLayout><ErrorBanner message={error || 'Tournament not found'} onRetry={load} /></PublicLayout>;

  const { tournament, teams, matches, isAdmin } = data;
  const bestBatter = leaderboards?.batting?.[0] || null;
  const bestBowler = leaderboards?.bowling?.[0] || null;
  const bestFielder = leaderboards?.fielding?.[0] || null;

  const renderBestPlayersSection = () => {
    const cards = [
      {
        key: 'batting',
        title: 'Best Batter',
        icon: Award,
        accent: 'bg-[#2A1742] text-white',
        badge: 'bg-[#E0F2FE] text-[#0C4A6E]',
        list: leaderboards?.batting || [],
        player: bestBatter,
        headline: bestBatter ? `${bestBatter.runs} runs` : null,
        detail: bestBatter
          ? `HS ${bestBatter.highestScore} · SR ${bestBatter.strikeRate.toFixed(1)} · ${bestBatter.fours}×4, ${bestBatter.sixes}×6`
          : 'No batting stats recorded yet.',
        rowMetric: (p) => `${p.runs} (${p.strikeRate.toFixed(1)})`,
      },
      {
        key: 'bowling',
        title: 'Best Bowler',
        icon: Target,
        accent: 'bg-[#B02D21] text-white',
        badge: 'bg-[#FFDAD5] text-[#410000]',
        list: leaderboards?.bowling || [],
        player: bestBowler,
        headline: bestBowler ? `${bestBowler.wickets} wkt${bestBowler.wickets === 1 ? '' : 's'}` : null,
        detail: bestBowler
          ? `Best ${bestBowler.bestBowling} · Econ ${bestBowler.economy.toFixed(2)} · ${bestBowler.oversBowled} ov`
          : 'No bowling stats recorded yet.',
        rowMetric: (p) => `${p.wickets}w (${p.economy.toFixed(2)})`,
      },
      {
        key: 'fielding',
        title: 'Best Fielder',
        icon: Shield,
        accent: 'bg-[#006C4A] text-white',
        badge: 'bg-[#D1FAE5] text-[#064E3B]',
        list: leaderboards?.fielding || [],
        player: bestFielder,
        headline: bestFielder ? `${bestFielder.totalFieldingDismissals} dismissal${bestFielder.totalFieldingDismissals === 1 ? '' : 's'}` : null,
        detail: bestFielder
          ? `${bestFielder.catches} catch · ${bestFielder.runOuts} run-out · ${bestFielder.stumpings} stumping`
          : 'No fielding dismissals recorded yet.',
        rowMetric: (p) => `${p.totalFieldingDismissals} (${p.catches}c/${p.runOuts}ro/${p.stumpings}st)`,
      },
    ];

    return (
      <section className="space-y-3" aria-label="Best Players">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl text-[#2A1742]">Best players</h2>
          <button
            type="button"
            onClick={() => setTab('leaderboard')}
            className="text-xs font-semibold text-[#2A1742] hover:underline cursor-pointer"
          >
            View full leaderboard →
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.key} className="flex flex-col justify-between rounded-xl border border-[#E5D8C6] bg-white p-5">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.badge}`}>
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {c.title}
                    </span>
                    {c.player && <span className="text-xs font-bold text-[#44474E]">#1</span>}
                  </div>
                  {c.player ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${c.accent}`}>
                          {initials(c.player.fullName)}
                        </div>
                        <div className="min-w-0">
                          <Link to={`/players/${c.player.playerId}`} className="block truncate text-base font-bold text-[#2A1742] hover:underline">
                            {c.player.fullName}
                          </Link>
                          <div className="truncate text-xs text-[#44474E]">{c.player.teamName || c.player.teamShortName}</div>
                        </div>
                      </div>
                      <div className="tnum text-right text-xl font-bold text-[#2A1742] shrink-0">{c.headline}</div>
                    </div>
                  ) : (
                    <p className="py-2 text-sm text-[#44474E]">{c.detail}</p>
                  )}
                </div>
                {c.player && c.list.length > 1 && (
                  <div className="mt-3 space-y-1 border-t border-[#EDE2D3] pt-2.5 text-xs">
                    {c.list.slice(1, 3).map((rp, i) => (
                      <div key={rp.playerId} className="flex items-center justify-between gap-2">
                        <span className="truncate text-[#211B10]">
                          <strong className="tnum text-[#44474E] mr-1">#{rp.rank || i + 2}</strong>
                          <Link to={`/players/${rp.playerId}`} className="font-medium hover:underline">{rp.fullName}</Link>
                        </span>
                        <span className="tnum shrink-0 font-semibold text-[#44474E]">{c.rowMetric(rp)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {c.player && (
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EDE2D3] pt-2.5 text-xs text-[#44474E]">
                    <span className="tnum truncate">{c.detail}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLbTab(c.key);
                        setTab('leaderboard');
                      }}
                      className="shrink-0 font-semibold text-[#2A1742] hover:underline cursor-pointer"
                    >
                      All ({c.list.length})
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  };
  const fixtures = matches.filter((m) => m.status === 'SCHEDULED' || m.status === 'LIVE' || m.status === 'INNINGS_BREAK');
  const results = matches.filter((m) => m.status === 'COMPLETED' || m.status === 'ABANDONED');
  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'teams', label: `Teams (${teams.length})` },
    { id: 'fixtures', label: `Fixtures (${fixtures.length})` },
    { id: 'results', label: `Results (${results.length})` },
    { id: 'points', label: 'Points table' },
    { id: 'leaderboard', label: 'Leaderboard' },
  ];

  return (
    <PublicLayout>
      <div className="space-y-6">
        <section className="rounded-3xl bg-gradient-to-br from-[#230E36] via-[#6B1253] to-[#C92347] p-5 text-white shadow-[0_20px_50px_-15px_rgba(35,14,54,0.45)] sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={tournament.status} />
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">{tournament.format} · {tournament.oversPerInnings} ov</span>
              </div>
              <h1 className="text-3xl sm:text-4xl">{tournament.name}</h1>
              {tournament.description && <p className="mt-2 max-w-2xl text-sm text-[#FDE68A]">{tournament.description}</p>}
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-[#FDE68A]">
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{tournament.location || 'TBD'}</span>
                <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{formatDate(tournament.startDate)} – {formatDate(tournament.endDate)}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/tournaments/${tournament.slug}/nrr-prediction`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#006C4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#05523D]"
              >
                <Calculator className="h-4 w-4" />
                NRR Prediction
              </Link>
              {isAdmin && (
                <Link to={`/admin/tournaments/${tournament._id}`} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#2A1742]">
                  <Settings className="h-4 w-4" />
                  Manage Tournament
                </Link>
              )}
            </div>
          </div>
        </section>

        <div className="no-scrollbar scroll-x-touch flex gap-1.5 border-b border-[#E5D8C6] pb-2" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-lg px-3.5 py-2 text-sm font-semibold cursor-pointer ${tab === t.id ? 'bg-[#2A1742] text-white' : 'text-[#44474E] hover:bg-[#FAECDB]'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="space-y-6">
            {/* Prominent Official Points Table / Leaderboard */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-2xl text-[#2A1742]">Official points table</h2>
                <div className="flex gap-2">
                  <Link
                    to={`/nrr-calculator?tournament=${tournament.slug}`}
                    className="rounded-lg border border-[#E5D8C6] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A1742] hover:bg-[#FFF2E1]"
                  >
                    NRR Calculator
                  </Link>
                  <Link
                    to={`/tournaments/${tournament.slug}/nrr-prediction`}
                    className="rounded-lg bg-[#006C4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#05523D]"
                  >
                    Predict Scenarios
                  </Link>
                </div>
              </div>
              <PointsTable
                rows={points}
                tournamentSlug={tournament.slug}
                tieBreakRules={pointsMeta.tieBreakRules}
                lastUpdatedAt={pointsMeta.lastUpdatedAt}
              />
            </div>

            {renderBestPlayersSection()}

            <div className="space-y-3">
              <h2 className="text-xl text-[#2A1742]">Recent &amp; live matches</h2>
              {matches.length === 0 ? (
                <EmptyState title="No matches scheduled" description="Fixtures will appear here once scheduled by the tournament admin." />
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {matches.slice(0, 6).map((m) => <MatchCard key={m._id} match={m} />)}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'teams' && (
          teams.length === 0 ? <EmptyState title="No teams added yet" /> : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {teams.map((t) => (
                <Link key={t._id} to={`/tournaments/${tournament.slug}/teams/${t._id}`} className="flex items-center gap-3 rounded-xl border border-[#E5D8C6] bg-white p-4 hover:border-[#2A1742]">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white" style={{ backgroundColor: t.primaryColor || '#2A1742' }}>
                    {t.shortName}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#2A1742]">{t.name}</div>
                    <div className="text-xs text-[#44474E]">{t.city || 'Club team'}</div>
                  </div>
                </Link>
              ))}
            </div>
          )
        )}

        {tab === 'fixtures' && (
          fixtures.length === 0 ? <EmptyState title="No upcoming fixtures" /> : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {fixtures.map((m) => <MatchCard key={m._id} match={m} />)}
            </div>
          )
        )}

        {tab === 'results' && (
          results.length === 0 ? <EmptyState title="No completed matches yet" /> : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {results.map((m) => <MatchCard key={m._id} match={m} />)}
            </div>
          )
        )}

        {tab === 'points' && (
          <PointsTable
            rows={points}
            tournamentSlug={tournament.slug}
            tieBreakRules={pointsMeta.tieBreakRules}
            lastUpdatedAt={pointsMeta.lastUpdatedAt}
          />
        )}

        {tab === 'leaderboard' && (() => {
          const renderCategoryTable = (cat) => {
            const list = leaderboards?.[cat] || [];
            const titles = {
              batting: 'Batting Rankings (All Batters)',
              bowling: 'Bowling Rankings (All Bowlers)',
              fielding: 'Fielding Rankings (All Fielders)',
            };
            return (
              <section key={cat} className="scroll-x-touch rounded-xl border border-[#E5D8C6] bg-white">
                <div className="flex items-center justify-between border-b border-[#EDE2D3] bg-[#2A1742] px-3.5 py-2.5 text-white sm:px-4">
                  <h3 className="text-sm font-semibold">{titles[cat]}</h3>
                  <span className="tnum shrink-0 text-xs text-[#FDE68A]">{list.length} ranked</span>
                </div>
                {list.length === 0 ? (
                  <div className="p-5 text-sm text-[#44474E]">No {cat} stats recorded yet in this tournament.</div>
                ) : (
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-[#EDE2D3] bg-[#FFF2E1] text-[11px] sm:text-xs font-semibold text-[#44474E]">
                      <tr>
                        <th className="px-2.5 py-2.5 sm:px-4">Rank</th>
                        <th className="sticky left-0 z-10 min-w-[120px] bg-[#FFF2E1] px-2.5 py-2.5 sm:px-4">Player</th>
                        <th className="px-3 py-2.5">Team</th>
                        <th className="px-3 py-2.5 text-right">M</th>
                        {cat === 'batting' && (
                          <>
                            <th className="px-3 py-2.5 text-right">Runs</th>
                            <th className="px-3 py-2.5 text-right">B</th>
                            <th className="px-3 py-2.5 text-right">HS</th>
                            <th className="px-3 py-2.5 text-right">4s/6s</th>
                            <th className="px-4 py-2.5 text-right">SR</th>
                          </>
                        )}
                        {cat === 'bowling' && (
                          <>
                            <th className="px-3 py-2.5 text-right">Wkts</th>
                            <th className="px-3 py-2.5 text-right">O</th>
                            <th className="px-3 py-2.5 text-right">R</th>
                            <th className="px-3 py-2.5 text-right">M</th>
                            <th className="px-3 py-2.5 text-right">Best</th>
                            <th className="px-4 py-2.5 text-right">Econ</th>
                          </>
                        )}
                        {cat === 'fielding' && (
                          <>
                            <th className="px-3 py-2.5 text-right">Total</th>
                            <th className="px-3 py-2.5 text-right">Catches</th>
                            <th className="px-3 py-2.5 text-right">Run-outs</th>
                            <th className="px-4 py-2.5 text-right">Stumpings</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDE2D3]">
                      {list.map((row, idx) => (
                        <tr key={row.playerId} className="group hover:bg-[#FFF8F3]">
                          <td className="tnum px-2.5 py-2.5 font-bold text-[#2A1742] sm:px-4">#{row.rank || idx + 1}</td>
                          <td className="sticky left-0 z-10 bg-white px-2.5 py-2.5 group-hover:bg-[#FFF8F3] sm:px-4">
                            <Link to={`/players/${row.playerId}`} className="font-semibold text-[#2A1742] hover:underline">
                              {row.fullName}
                            </Link>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#44474E]">{row.teamShortName || row.teamName}</td>
                          <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.matchesPlayed}</td>
                          {cat === 'batting' && (
                            <>
                              <td className="tnum px-3 py-2.5 text-right font-bold text-[#2A1742]">{row.runs}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.balls}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.highestScore}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.fours}/{row.sixes}</td>
                              <td className="tnum px-4 py-2.5 text-right font-semibold">{row.strikeRate.toFixed(1)}</td>
                            </>
                          )}
                          {cat === 'bowling' && (
                            <>
                              <td className="tnum px-3 py-2.5 text-right font-bold text-[#B02D21]">{row.wickets}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.oversBowled}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.runsConceded}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.maidens}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.bestBowling}</td>
                              <td className="tnum px-4 py-2.5 text-right font-semibold">{row.economy.toFixed(2)}</td>
                            </>
                          )}
                          {cat === 'fielding' && (
                            <>
                              <td className="tnum px-3 py-2.5 text-right font-bold text-[#006C4A]">{row.totalFieldingDismissals}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.catches}</td>
                              <td className="tnum px-3 py-2.5 text-right text-[#44474E]">{row.runOuts}</td>
                              <td className="tnum px-4 py-2.5 text-right text-[#44474E]">{row.stumpings}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            );
          };

          const catsToShow = lbTab === 'all' ? ['batting', 'bowling', 'fielding'] : [lbTab];

          return (
            <div className="space-y-5">
              {renderBestPlayersSection()}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all', label: 'All Categories' },
                    { id: 'batting', label: `Batting (${leaderboards?.batting?.length || 0})` },
                    { id: 'bowling', label: `Bowling (${leaderboards?.bowling?.length || 0})` },
                    { id: 'fielding', label: `Fielding (${leaderboards?.fielding?.length || 0})` },
                  ].map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setLbTab(k.id)}
                      className={`rounded-lg px-3 py-1.5 text-sm font-semibold cursor-pointer ${lbTab === k.id ? 'bg-[#006C4A] text-white' : 'border border-[#E5D8C6] bg-white text-[#44474E]'}`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-[#44474E]">Ranked strictly from recorded deliveries · Min qualification: {leaderboards?.thresholds?.minBallsForStrikeRate || 10} balls / {leaderboards?.thresholds?.minOversForEconomy || 1} ov for rates</p>
              </div>
              <div className="space-y-5">{catsToShow.map(renderCategoryTable)}</div>
            </div>
          );
        })()}
      </div>
    </PublicLayout>
  );
}
