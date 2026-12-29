import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Plus, Info, Trash2, UserMinus, Zap } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner, PermissionDenied } from '../../components/common/UIStates.jsx';
import { ImageUpload } from '../../components/common/ImageUpload.jsx';
import { formatDateTime } from '../../utils/format.js';

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ManageTournamentPage() {
  const { tournamentId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState('teams');
  const [data, setData] = useState(null);
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const [teamForm, setTeamForm] = useState({ name: '', shortName: '', city: '', primaryColor: '#2A1742', logoUrl: '' });
  const [playerForm, setPlayerForm] = useState({ fullName: '', phone: '', email: '', playingRole: 'ALL_ROUNDER', jerseyNumber: '', teamId: '', photoUrl: '' });
  const [matchForm, setMatchForm] = useState({ teamAId: '', teamBId: '', venue: '', scheduledAt: toLocalDateTimeInput() });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tRes, tmRes, pRes] = await Promise.all([
        api.get(`/tournaments/${tournamentId}`),
        api.get(`/tournaments/${tournamentId}/teams`),
        api.get(`/tournaments/${tournamentId}/players`),
      ]);
      setData(tRes.data.data);
      setTeams(tmRes.data.data.teams || []);
      setPlayers(pRes.data.data.players || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

  useEffect(() => {
    load();
  }, [load]);

  const addTeam = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.post(`/tournaments/${tournamentId}/teams`, {
        ...teamForm,
        logoUrl: teamForm.logoUrl || null,
      });
      setTeamForm({ name: '', shortName: '', city: '', primaryColor: '#2A1742', logoUrl: '' });
      setMsg('Team added successfully.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const addPlayer = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      const res = await api.post(`/tournaments/${tournamentId}/players`, {
        fullName: playerForm.fullName,
        phone: playerForm.phone,
        email: playerForm.email || undefined,
        playingRole: playerForm.playingRole || null,
        jerseyNumber: playerForm.jerseyNumber ? Number(playerForm.jerseyNumber) : null,
        teamId: playerForm.teamId || null,
        photoUrl: playerForm.photoUrl || null,
      });
      const dup = res.data.data.possibleDuplicates;
      setPlayerForm({ fullName: '', phone: '', email: '', playingRole: 'ALL_ROUNDER', jerseyNumber: '', teamId: playerForm.teamId, photoUrl: '' });
      setMsg(`Player profile created (UNCLAIMED, mobile normalized to ${res.data.data.player.normalizedPhone}).${dup > 0 ? ` Note: ${dup} existing record(s) share this phone.` : ''}`);
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const deleteTeam = async (team) => {
    const note = team.squadCount > 0 ? ` and remove its ${team.squadCount} squad player link(s)` : '';
    if (!window.confirm(`Delete team "${team.name}"${note} from this tournament?`)) return;
    setMsg('');
    setError('');
    try {
      await api.delete(`/tournaments/${tournamentId}/teams/${team._id}`);
      setMsg(`Team "${team.name}" removed from this tournament.`);
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const removePlayerFromTeam = async (player) => {
    if (!player.team?._id) return;
    if (!window.confirm(`Remove "${player.fullName}" from "${player.team.name}"? Their player profile will stay in the tournament so you can assign them to another team.`)) return;
    setMsg('');
    setError('');
    try {
      await api.delete(`/tournaments/${tournamentId}/teams/${player.team._id}/players/${player._id}`);
      setMsg(`Removed "${player.fullName}" from ${player.team.name}. Player profile kept as unassigned.`);
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const assignPlayerToTeam = async (player, teamId) => {
    if (!teamId) return;
    setMsg('');
    setError('');
    try {
      await api.post(`/tournaments/${tournamentId}/teams/${teamId}/players`, { playerId: player._id });
      const teamName = teams.find((t) => String(t._id) === String(teamId))?.name || 'team';
      setMsg(`Assigned "${player.fullName}" to ${teamName}.`);
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const deletePlayer = async (player) => {
    if (!window.confirm(`Delete player "${player.fullName}" from this tournament?`)) return;
    setMsg('');
    setError('');
    try {
      await api.delete(`/tournaments/${tournamentId}/players/${player._id}`);
      setMsg(`Player "${player.fullName}" removed from this tournament.`);
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const addMatch = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');
    try {
      await api.post(`/tournaments/${tournamentId}/matches`, {
        ...matchForm,
        venue: matchForm.venue || data?.tournament?.location || '',
        scheduledAt: matchForm.scheduledAt ? new Date(matchForm.scheduledAt).toISOString() : new Date().toISOString(),
      });
      setMsg('Match scheduled successfully.');
      load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const scheduleNow = async () => {
    setMsg('');
    setError('');
    if (!matchForm.teamAId || !matchForm.teamBId) {
      setError('Select Team A and Team B first.');
      return;
    }
    try {
      const res = await api.post(`/tournaments/${tournamentId}/matches`, {
        teamAId: matchForm.teamAId,
        teamBId: matchForm.teamBId,
        venue: matchForm.venue || data?.tournament?.location || '',
        scheduledAt: new Date().toISOString(),
      });
      const newMatchId = res.data.data.match._id;
      navigate(`/scorer/matches/${newMatchId}`);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading) return <DashboardLayout title="Manage Tournament"><LoadingSkeleton rows={4} /></DashboardLayout>;
  if (!data?.tournament) return <DashboardLayout title="Manage Tournament"><ErrorBanner message={error || 'Not found'} /></DashboardLayout>;
  if (!data.isAdmin) {
    return (
      <DashboardLayout title={data.tournament.name}>
        <PermissionDenied message="Only admins of this tournament can manage its teams, players, and fixtures." />
      </DashboardLayout>
    );
  }

  const { tournament, matches } = data;
  return (
    <DashboardLayout
      title={tournament.name}
      subtitle={`${tournament.format} · ${tournament.oversPerInnings} ov · ${tournament.location || 'TBD'}`}
      actions={
        <Link to={`/tournaments/${tournament.slug}`} className="rounded-lg border border-[#E5D8C6] px-3 py-1.5 text-xs font-semibold text-[#2A1742]">
          View Public Page
        </Link>
      }
    >
      <div className="space-y-5">
        <ErrorBanner message={error} />
        {msg && <div className="rounded-lg border border-[#A7F3D0] bg-[#D1FAE5] px-4 py-2.5 text-sm text-[#064E3B]">{msg}</div>}

        <div className="flex gap-2 border-b border-[#E5D8C6] pb-2">
          {['teams', 'players', 'matches'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize cursor-pointer ${tab === t ? 'bg-[#2A1742] text-white' : 'text-[#44474E] hover:bg-[#FAECDB]'}`}
            >
              {t} ({t === 'teams' ? teams.length : t === 'players' ? players.length : matches.length})
            </button>
          ))}
        </div>

        {tab === 'teams' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={addTeam} className="space-y-3 rounded-xl border border-[#E5D8C6] bg-white p-5">
              <h2 className="text-lg text-[#2A1742]">Add team</h2>
              <input required placeholder="Team name" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
              <input required maxLength={8} placeholder="Short code (e.g. RST)" value={teamForm.shortName} onChange={(e) => setTeamForm({ ...teamForm, shortName: e.target.value.toUpperCase() })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
              <input placeholder="City (optional)" value={teamForm.city} onChange={(e) => setTeamForm({ ...teamForm, city: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
              <ImageUpload label="Team logo (optional)" value={teamForm.logoUrl} onChange={(url) => setTeamForm({ ...teamForm, logoUrl: url })} category="teams" />
              <Button type="submit" className="w-full"><Plus className="h-4 w-4" /> Add Team</Button>
            </form>
            <div className="lg:col-span-2 space-y-3">
              {teams.length === 0 ? <EmptyState title="No teams added yet" /> : teams.map((t) => (
                <div key={t._id} className="flex items-center justify-between rounded-xl border border-[#E5D8C6] bg-white p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ backgroundColor: t.primaryColor || '#2A1742' }}>{t.shortName}</span>
                    <div>
                      <div className="font-semibold text-[#2A1742]">{t.name}</div>
                      <div className="text-xs text-[#44474E]">{t.squadCount || 0} players</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link to={`/teams/${t._id}`} className="rounded-lg border border-[#E5D8C6] px-3 py-1.5 text-xs font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                      View
                    </Link>
                    <button
                      type="button"
                      onClick={() => deleteTeam(t)}
                      aria-label={`Delete ${t.name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#FECDD3] bg-[#FFDAD5] px-2.5 py-1.5 text-xs font-semibold text-[#410000] hover:bg-[#FECDD3] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'players' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={addPlayer} className="space-y-3 rounded-xl border border-[#E5D8C6] bg-white p-5">
              <h2 className="text-lg text-[#2A1742]">Add player profile</h2>
              <div className="flex items-start gap-1.5 rounded-lg bg-[#E0F2FE] p-2.5 text-xs text-[#0C4A6E]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>Admin-created profile. Can be used without a login account and stays ready for future verified phone claiming.</span>
              </div>
              <input required placeholder="Full name *" value={playerForm.fullName} onChange={(e) => setPlayerForm({ ...playerForm, fullName: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
              <input required placeholder="Mobile number * (e.g. +919876543210)" value={playerForm.phone} onChange={(e) => setPlayerForm({ ...playerForm, phone: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
              <input type="email" placeholder="Email (optional)" value={playerForm.email} onChange={(e) => setPlayerForm({ ...playerForm, email: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
              <select value={playerForm.teamId} onChange={(e) => setPlayerForm({ ...playerForm, teamId: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm">
                <option value="">Assign to team (optional)</option>
                {teams.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={playerForm.playingRole} onChange={(e) => setPlayerForm({ ...playerForm, playingRole: e.target.value })} className="rounded-lg border border-[#E5D8C6] px-2 py-2 text-sm">
                  <option value="BATTER">Batter</option>
                  <option value="BOWLER">Bowler</option>
                  <option value="ALL_ROUNDER">All-rounder</option>
                  <option value="WICKETKEEPER">Wicketkeeper</option>
                </select>
                <input type="number" min={0} max={999} placeholder="Jersey #" value={playerForm.jerseyNumber} onChange={(e) => setPlayerForm({ ...playerForm, jerseyNumber: e.target.value })} className="rounded-lg border border-[#E5D8C6] px-2 py-2 text-sm tnum" />
              </div>
              <ImageUpload label="Player photo (optional)" value={playerForm.photoUrl} onChange={(url) => setPlayerForm({ ...playerForm, photoUrl: url })} category="players" />
              <Button type="submit" className="w-full"><Plus className="h-4 w-4" /> Create Player</Button>
            </form>
            <div className="lg:col-span-2 overflow-x-auto rounded-xl border border-[#E5D8C6] bg-white">
              {players.length === 0 ? <div className="p-6"><EmptyState title="No players created yet" /></div> : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#EDE2D3] bg-[#FFF2E1] text-xs font-semibold text-[#44474E]">
                    <tr>
                      <th className="px-4 py-3">Player</th>
                      <th className="px-3 py-3">Team</th>
                      <th className="px-3 py-3">Mobile (Private)</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDE2D3]">
                    {players.map((p) => (
                      <tr key={`${p._id}-${p.team?._id || 'none'}`}>
                        <td className="px-4 py-3 font-semibold text-[#2A1742]">{p.fullName}</td>
                        <td className="px-3 py-3 text-[#44474E]">
                          {p.team ? (
                            <span className="font-medium text-[#211B10]">{p.team.shortName}</span>
                          ) : (
                            <select
                              aria-label={`Assign ${p.fullName} to team`}
                              defaultValue=""
                              onChange={(e) => assignPlayerToTeam(p, e.target.value)}
                              className="rounded-md border border-[#E5D8C6] bg-white px-2 py-1 text-xs text-[#2A1742]"
                            >
                              <option value="">Unassigned — Assign...</option>
                              {teams.map((t) => (
                                <option key={t._id} value={t._id}>{t.name}</option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="tnum px-3 py-3 font-[Red_Hat_Mono] text-xs text-[#44474E]">{p.normalizedPhone || '-'}</td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${p.profileStatus === 'CLAIMED' ? 'bg-[#D1FAE5] text-[#064E3B]' : 'bg-[#FAECDB] text-[#44474E]'}`}>
                            {p.profileStatus || 'UNCLAIMED'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {p.team && (
                              <button
                                type="button"
                                onClick={() => removePlayerFromTeam(p)}
                                aria-label={`Remove ${p.fullName} from ${p.team.name}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#78350F] hover:bg-[#FDE68A] cursor-pointer"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                                <span>Remove from team</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deletePlayer(p)}
                              aria-label={`Delete ${p.fullName}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#FECDD3] bg-[#FFDAD5] px-2.5 py-1 text-xs font-semibold text-[#410000] hover:bg-[#FECDD3] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tab === 'matches' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form onSubmit={addMatch} className="space-y-3 rounded-xl border border-[#E5D8C6] bg-white p-5">
              <h2 className="text-lg text-[#2A1742]">Schedule match</h2>
              <select required value={matchForm.teamAId} onChange={(e) => setMatchForm({ ...matchForm, teamAId: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm">
                <option value="">Select Team A *</option>
                {teams.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
              <select required value={matchForm.teamBId} onChange={(e) => setMatchForm({ ...matchForm, teamBId: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm">
                <option value="">Select Team B *</option>
                {teams.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
              <input placeholder={`Venue (default: ${tournament.location || 'TBD'})`} value={matchForm.venue} onChange={(e) => setMatchForm({ ...matchForm, venue: e.target.value })} className="w-full rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
              <div className="flex items-center gap-2">
                <input type="datetime-local" required value={matchForm.scheduledAt} onChange={(e) => setMatchForm({ ...matchForm, scheduledAt: e.target.value })} className="flex-1 rounded-lg border border-[#E5D8C6] px-3 py-2 text-sm" />
                <button
                  type="button"
                  onClick={() =>
                    setMatchForm((f) => ({
                      ...f,
                      scheduledAt: toLocalDateTimeInput(new Date()),
                      venue: f.venue || tournament.location || '',
                    }))
                  }
                  className="shrink-0 rounded-lg border border-[#E5D8C6] bg-[#FFF2E1] px-2.5 py-2 text-xs font-semibold text-[#2A1742] hover:bg-[#F4E6D5] cursor-pointer"
                >
                  Now
                </button>
              </div>
              <Button type="button" variant="emerald" onClick={scheduleNow} className="w-full">
                <Zap className="h-4 w-4" /> Schedule Now &amp; Score
              </Button>
              <Button type="submit" variant="secondary" className="w-full"><Plus className="h-4 w-4" /> Schedule Match</Button>
            </form>
            <div className="lg:col-span-2 space-y-3">
              {matches.length === 0 ? <EmptyState title="No matches scheduled yet" /> : matches.map((m) => (
                <div key={m._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5D8C6] bg-white p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#2A1742]">{m.teamAId?.name} vs {m.teamBId?.name}</span>
                      <StatusBadge status={m.status} />
                    </div>
                    <div className="text-xs text-[#44474E] mt-1">{m.venue || 'TBD'} · {formatDateTime(m.scheduledAt)}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/admin/matches/${m._id}`} className="rounded-lg bg-[#2A1742] px-3 py-1.5 text-xs font-semibold text-white">Setup &amp; Admin</Link>
                    <Link to={`/scorer/matches/${m._id}`} className="rounded-lg bg-[#006C4A] px-3 py-1.5 text-xs font-semibold text-white">Score</Link>
                    <Link to={`/matches/${m._id}`} className="rounded-lg border border-[#E5D8C6] px-3 py-1.5 text-xs font-semibold text-[#2A1742]">Public</Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
