import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { COLORS } from '../constants/colors';

export const BrandLogo = ({ size = 'medium', showTagline = true }) => {
  const isLarge = size === 'large';
  const isSmall = size === 'small';

  const badgeSize = isLarge ? 64 : isSmall ? 38 : 48;
  const fontSize = isLarge ? 28 : isSmall ? 18.5 : 23;

  return (
    <View style={styles.container}>
      <View style={styles.brandRow}>
        <View style={[styles.logoBadge, { width: badgeSize, height: badgeSize, borderRadius: badgeSize * 0.28 }]}>
          <Image
            source={require('../../assets/images/icon.png')}
            style={{ width: badgeSize, height: badgeSize, borderRadius: badgeSize * 0.28 }}
            resizeMode="contain"
          />
        </View>

        <View style={styles.titleCol}>
          <View style={styles.nameRow}>
            <Text style={[styles.titlePrimary, { fontSize }]}>Campus</Text>
            <Text style={[styles.titleAccent, { fontSize }]}>Vote</Text>
            <View style={styles.liveDot} />
          </View>
          {showTagline && (
            <Text style={styles.tagline}>OFFICIAL STUDENT ELECTIONS</Text>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBadge: {
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  titleCol: {
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titlePrimary: {
    color: COLORS.text,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  titleAccent: {
    color: COLORS.primary,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.emerald,
    marginLeft: 6,
    marginTop: 2,
  },
  tagline: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 2,
  },
});
