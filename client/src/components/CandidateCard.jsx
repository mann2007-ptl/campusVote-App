import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.82;

export const CandidateCard = ({
  candidate,
  isSelected,
  onSelect,
  onOpenManifesto,
}) => {
  const isNota = Boolean(candidate?.isNota);

  return (
    <View style={[styles.card, isNota && styles.cardNota, isSelected && styles.cardSelected]}>
      {isNota ? (
        <View style={styles.notaAvatarCircle}>
          <Ionicons name="hand-left-outline" size={44} color={COLORS.teal} />
        </View>
      ) : (
        <Image
          source={{
            uri: candidate.photoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
          }}
          style={styles.avatar}
        />
      )}

      <View style={styles.badgeRow}>
        <View style={[styles.verifiedBadge, isNota && { backgroundColor: COLORS.tintTeal, borderColor: '#99F6E4' }]}>
          <Ionicons
            name={isNota ? 'shield-checkmark' : 'checkmark-circle'}
            size={13}
            color={isNota ? COLORS.teal : COLORS.emerald}
          />
          <Text style={[styles.verifiedBadgeText, isNota && { color: COLORS.teal }]}>
            {isNota ? 'Constitutional Abstention' : 'Commission Vetted'}
          </Text>
        </View>
        {candidate.studentId ? (
          <View style={styles.rollBadge}>
            <Text style={styles.rollBadgeText}>{candidate.studentId}</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.candidateName}>{candidate.name}</Text>

      {candidate.department ? (
        <Text style={styles.candidateDept}>{candidate.department}</Text>
      ) : null}

      {candidate.slogan ? (
        <View style={styles.sloganBox}>
          <Text style={styles.sloganText} numberOfLines={2}>
            "{candidate.slogan}"
          </Text>
        </View>
      ) : null}

      <TouchableOpacity style={styles.manifestoBtn} onPress={onOpenManifesto} activeOpacity={0.7}>
        <Ionicons name="document-text-outline" size={15} color={COLORS.primary} />
        <Text style={styles.manifestoBtnText}>
          Read Manifesto ({candidate.manifesto?.length || 0} Points)
        </Text>
        <Ionicons name="chevron-forward" size={13} color={COLORS.textMuted} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.selectBtn, isSelected && styles.selectBtnActive]}
        onPress={onSelect}
        activeOpacity={0.85}
      >
        <Ionicons
          name={isSelected ? 'checkmark-circle' : 'radio-button-off'}
          size={17}
          color={isSelected ? COLORS.white : COLORS.textSecondary}
        />
        <Text style={[styles.selectBtnText, isSelected && styles.selectBtnTextActive]}>
          {isSelected ? 'Candidate Selected' : 'Select Candidate'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 20,
    marginHorizontal: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  cardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.tintPrimary,
  },
  cardNota: {
    backgroundColor: '#F8FAFC',
    borderColor: '#99F6E4',
  },
  notaAvatarCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: COLORS.tintTeal,
    borderWidth: 3,
    borderColor: '#99F6E4',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 3,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.tintEmerald,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  verifiedBadgeText: {
    color: COLORS.emerald,
    fontSize: 11.5,
    fontWeight: '700',
  },
  rollBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  rollBadgeText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  candidateName: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 2,
    textAlign: 'center',
  },
  candidateDept: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  sloganBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    width: '100%',
  },
  sloganText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#475569',
    textAlign: 'center',
  },
  manifestoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceLight,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    width: '100%',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  manifestoBtnText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  selectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceLight,
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  selectBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  selectBtnText: {
    color: COLORS.textSecondary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  selectBtnTextActive: {
    color: COLORS.white,
    fontWeight: '800',
  },
});
