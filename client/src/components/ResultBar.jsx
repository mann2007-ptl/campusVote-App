import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

export const ResultBar = ({ name, photoUrl, votes, percentage, isWinner }) => {
  const barAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(barAnim, {
      toValue: percentage,
      duration: 700,
      useNativeDriver: false,
    }).start();
  }, [percentage]);

  const barWidth = barAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={[styles.card, isWinner && styles.cardWinner]}>
      <View style={styles.topRow}>
        <View style={styles.candidateCol}>
          <Image
            source={{
              uri: photoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
            }}
            style={styles.avatar}
          />
          <View>
            <View style={styles.nameRow}>
              <Text style={styles.name}>{name}</Text>
              {isWinner && (
                <View style={styles.winnerBadge}>
                  <Ionicons name="trophy" size={11} color={COLORS.amber} />
                  <Text style={styles.winnerText}>WINNER</Text>
                </View>
              )}
            </View>
            <Text style={styles.voteCount}>
              {votes} {votes === 1 ? 'vote' : 'votes'}
            </Text>
          </View>
        </View>

        <Text style={[styles.percentageText, isWinner && styles.percentageWinner]}>
          {percentage}%
        </Text>
      </View>

      <View style={styles.barTrack}>
        <Animated.View
          style={[
            styles.barFill,
            { width: barWidth },
            isWinner ? styles.barFillWinner : styles.barFillNormal,
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    padding: 16,
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardWinner: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.tintAmber,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  candidateCol: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    marginRight: 10,
    backgroundColor: COLORS.surfaceLight,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  winnerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  winnerText: {
    color: COLORS.amberDark,
    fontSize: 10.5,
    fontWeight: '800',
  },
  voteCount: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    marginTop: 1,
  },
  percentageText: {
    color: COLORS.text,
    fontSize: 17.5,
    fontWeight: '900',
  },
  percentageWinner: {
    color: COLORS.amberDark,
  },
  barTrack: {
    height: 8,
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  barFillNormal: {
    backgroundColor: COLORS.primary,
  },
  barFillWinner: {
    backgroundColor: COLORS.amber,
  },
});
