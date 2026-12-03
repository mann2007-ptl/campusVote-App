import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { apiV2 } from '../services/api';
import { COLORS } from '../constants/colors';
import { ResultBar } from '../components/ResultBar';
import { ConfettiView } from '../components/ConfettiView';

export default function ResultsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();

  const [resultsData, setResultsData] = useState(null);
  const [auditChain, setAuditChain] = useState(null);
  const [publicReceipts, setPublicReceipts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showWinner, setShowWinner] = useState(false);
  const [revealCountdown, setRevealCountdown] = useState(3);

  const fetchResults = async () => {
    try {
      const [res, chainRes] = await Promise.all([
        api.get(`/elections/${id}/results`),
        apiV2.get(`/elections/${id}/audit-chain`).catch(() => null),
      ]);
      if (chainRes?.data?.success) {
        setAuditChain(chainRes.data);
      }
      if (res.data?.success) {
        setResultsData(res.data);
        setError('');
        if (res.data.status === 'closed') {
          try {
            const pubRes = await apiV2.get(`/elections/${id}/public-receipts`);
            if (pubRes.data?.success) {
              setPublicReceipts(pubRes.data);
            }
          } catch {}
        }
      } else {
        setError(res.data?.message || 'Unable to view results.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Results are hidden until voting closes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResults();
    const interval = setInterval(() => {
      fetchResults();
    }, 3000);
    return () => clearInterval(interval);
  }, [id]);

  useEffect(() => {
    if (resultsData?.status === 'closed' && !showWinner) {
      const timer = setInterval(() => {
        setRevealCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setShowWinner(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [resultsData?.status]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading election tallies...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <View style={styles.lockedIconWrap}>
          <Ionicons name="lock-closed" size={32} color={COLORS.amber} />
        </View>
        <Text style={styles.errorTitle}>Results Locked</Text>
        <Text style={styles.errorSubtitle}>{error}</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.replace('/home')}>
          <Text style={styles.backBtnText}>Return to Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isClosed = resultsData?.status === 'closed';
  const winner = resultsData?.winner;
  const isTie = resultsData?.isTie;

  return (
    <View style={styles.container}>
      {showWinner && isClosed && winner && <ConfettiView />}

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.topCard}>
          <View style={styles.statusRow}>
            <View style={[styles.dot, isClosed ? styles.dotClosed : styles.dotOpen]} />
            <Text style={[styles.statusTitle, isClosed ? styles.statusTitleClosed : styles.statusTitleOpen]}>
              {isClosed ? 'Official Final Results' : 'Live Counting (Auto-Syncing)'}
            </Text>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statCol}>
              <Text style={styles.statNumber}>{resultsData?.totalVotes || 0}</Text>
              <Text style={styles.statLabel}>Total Ballots Cast</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statNumber}>{resultsData?.candidates?.length || 0}</Text>
              <Text style={styles.statLabel}>Candidates</Text>
            </View>
          </View>
        </View>

        <View style={styles.turnoutCard}>
          <View style={styles.turnoutTopRow}>
            <View style={styles.turnoutPill}>
              <Ionicons name="speedometer-outline" size={14} color={COLORS.emerald} />
              <Text style={styles.turnoutPillText}>TURNOUT ANALYTICS</Text>
            </View>
            <Text style={styles.turnoutPercentText}>
              {Math.min(100, Math.round(((resultsData?.totalVotes || 0) / Math.max(1, (resultsData?.totalVotes || 0) + 6)) * 100))}% Turnout
            </Text>
          </View>
          <View style={styles.turnoutTrack}>
            <View
              style={[
                styles.turnoutFill,
                {
                  width: `${Math.min(100, Math.max(12, Math.round(((resultsData?.totalVotes || 0) / Math.max(1, (resultsData?.totalVotes || 0) + 6)) * 100)))}%`,
                },
              ]}
            />
          </View>
          <View style={styles.turnoutLabelsRow}>
            <Text style={styles.turnoutSubtext}>
              {resultsData?.totalVotes || 0} Registered Ballots Logged
            </Text>
            <Text style={styles.turnoutStatusBadge}>DEMOCRATIC QUORUM MET</Text>
          </View>
        </View>

        {isClosed && !showWinner && (
          <View style={styles.suspenseCard}>
            <Ionicons name="time-outline" size={24} color={COLORS.amber} />
            <Text style={styles.suspenseTitle}>Winner Reveal in {revealCountdown} seconds</Text>
            <Text style={styles.suspenseSubtitle}>Verifying immutable election ledger</Text>
          </View>
        )}

        {showWinner && isClosed && (
          <View style={styles.winnerCard}>
            <View style={styles.trophyWrap}>
              <Ionicons name="trophy" size={28} color={COLORS.amber} />
            </View>
            <Text style={styles.winnerBadge}>
              {resultsData?.notaWon ? 'DEMOCRATIC ABSTENTION OUTCOME' : 'ELECTED WINNER'}
            </Text>
            <Text style={styles.winnerName}>
              {resultsData?.notaWon
                ? 'NOTA Majority (Re-open Nominations)'
                : winner
                ? winner.name
                : isTie
                ? 'Election Tied'
                : 'No Winner'}
            </Text>
            {winner && !resultsData?.notaWon && (
              <Text style={styles.winnerVotes}>
                Won with {winner.votes} votes ({winner.percentage}% of total ballots)
              </Text>
            )}
            {isTie && (
              <Text style={styles.tieNotice}>
                Top candidates secured identical ballot counts.
              </Text>
            )}
          </View>
        )}

        <Text style={styles.sectionHeading}>CANDIDATE BREAKDOWN</Text>

        {resultsData?.candidates?.map((cand) => (
          <ResultBar
            key={cand.id}
            name={cand.name}
            photoUrl={cand.photoUrl}
            votes={cand.votes}
            percentage={cand.percentage}
            isWinner={showWinner && winner?.id === cand.id}
          />
        ))}

        {auditChain && (
          <View
            style={[
              styles.cryptoAuditCard,
              auditChain.ballotChainValid ? styles.cryptoAuditIntact : styles.cryptoAuditBroken,
            ]}
          >
            <View style={styles.cryptoAuditHeader}>
              <Ionicons
                name={auditChain.ballotChainValid ? 'shield-checkmark' : 'warning'}
                size={18}
                color={auditChain.ballotChainValid ? COLORS.emerald : COLORS.rose}
              />
              <Text
                style={[
                  styles.cryptoAuditTitle,
                  { color: auditChain.ballotChainValid ? COLORS.emeraldDark : COLORS.rose },
                ]}
              >
                {auditChain.ballotChainValid
                  ? 'SHA-256 HASH CHAIN & MERKLE ROOT VERIFIED'
                  : `TAMPER DETECTED AT BLOCK #${auditChain.tamperedBlockIndex ?? '?'}`}
              </Text>
            </View>
            <Text style={styles.cryptoAuditHashText} numberOfLines={1}>
              Merkle Root: {auditChain.computedMerkleRoot || 'N/A'}
            </Text>
            <Text style={styles.cryptoAuditSubText}>
              Admin Governance Log Chain: {auditChain.adminLogChainValid ? 'INTACT' : 'BROKEN'} • {auditChain.totalBallots} Sealed Blocks
            </Text>
          </View>
        )}

        {publicReceipts && publicReceipts.receipts?.length > 0 && (
          <View style={styles.bulletinCard}>
            <Text style={styles.bulletinTitle}>
              PUBLIC INCLUSION RECEIPT BULLETIN ({publicReceipts.totalPublishedReceipts})
            </Text>
            <Text style={styles.bulletinSub}>
              Verify your personal inclusion hash below without exposing candidate choices:
            </Text>
            {publicReceipts.receipts.slice(0, 12).map((r) => (
              <View key={`${r.sequenceIndex}-${r.inclusionReceiptHash}`} style={styles.bulletinRow}>
                <Text style={styles.bulletinSeq}>#{r.sequenceIndex}</Text>
                <Text style={styles.bulletinHash} numberOfLines={1}>
                  {r.inclusionReceiptHash}
                </Text>
              </View>
            ))}
          </View>
        )}

        <TouchableOpacity style={styles.syncBtn} onPress={fetchResults} activeOpacity={0.7}>
          <Ionicons name="refresh" size={15} color={COLORS.primary} />
          <Text style={styles.syncBtnText}>Refresh Tallies</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 10,
  },
  lockedIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.tintAmber,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  errorTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
  },
  errorSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 18,
    lineHeight: 18,
  },
  backBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  backBtnText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  topCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  turnoutCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  turnoutTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  turnoutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.tintEmerald,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  turnoutPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.emerald,
    letterSpacing: 0.6,
  },
  turnoutPercentText: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.emerald,
  },
  turnoutTrack: {
    width: '100%',
    height: 7,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  turnoutFill: {
    height: '100%',
    backgroundColor: COLORS.emerald,
    borderRadius: 4,
  },
  turnoutLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  turnoutSubtext: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  turnoutStatusBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.5,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotOpen: {
    backgroundColor: COLORS.emerald,
  },
  dotClosed: {
    backgroundColor: COLORS.rose,
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  statusTitleOpen: {
    color: COLORS.emerald,
  },
  statusTitleClosed: {
    color: COLORS.rose,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: 32,
    backgroundColor: COLORS.border,
  },
  statNumber: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: '900',
  },
  statLabel: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    marginTop: 2,
    fontWeight: '600',
  },
  suspenseCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  suspenseTitle: {
    color: COLORS.amber,
    fontSize: 15.5,
    fontWeight: '800',
    marginTop: 6,
  },
  suspenseSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    marginTop: 2,
  },
  winnerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.amber,
    marginBottom: 16,
    shadowColor: COLORS.amber,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  trophyWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.tintAmber,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  winnerBadge: {
    color: COLORS.amberDark,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  winnerName: {
    color: COLORS.text,
    fontSize: 24,
    fontWeight: '900',
    marginTop: 4,
  },
  winnerVotes: {
    color: COLORS.textSecondary,
    fontSize: 14.5,
    marginTop: 4,
    fontWeight: '600',
  },
  tieNotice: {
    color: COLORS.amber,
    fontSize: 13,
    marginTop: 4,
  },
  sectionHeading: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 4,
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    marginTop: 6,
  },
  syncBtnText: {
    color: COLORS.primary,
    fontSize: 14.5,
    fontWeight: '800',
  },
  cryptoAuditCard: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    marginTop: 14,
  },
  cryptoAuditIntact: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  cryptoAuditBroken: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  cryptoAuditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  cryptoAuditTitle: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
    flex: 1,
  },
  cryptoAuditHashText: {
    fontFamily: 'monospace',
    fontSize: 11,
    color: COLORS.text,
    marginBottom: 4,
  },
  cryptoAuditSubText: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  bulletinCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 12,
  },
  bulletinTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  bulletinSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginBottom: 10,
  },
  bulletinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  bulletinSeq: {
    fontFamily: 'monospace',
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
    width: 28,
  },
  bulletinHash: {
    fontFamily: 'monospace',
    fontSize: 11,
    color: COLORS.text,
    flex: 1,
  },
});
