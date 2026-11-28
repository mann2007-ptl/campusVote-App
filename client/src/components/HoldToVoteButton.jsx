import React, { useState, useRef } from 'react';
import { View, Text, TouchableWithoutFeedback, StyleSheet, Animated } from 'react-native';
import Haptics from '../utils/haptics';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

export const HoldToVoteButton = ({ onComplete, disabled = false }) => {
  const [isHolding, setIsHolding] = useState(false);
  const fillAnim = useRef(new Animated.Value(0)).current;
  const hapticInterval = useRef(null);

  const startHold = () => {
    if (disabled) return;
    setIsHolding(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

    hapticInterval.current = setInterval(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }, 400);

    Animated.timing(fillAnim, {
      toValue: 1,
      duration: 2000,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        clearInterval(hapticInterval.current);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onComplete();
        resetHold();
      }
    });
  };

  const cancelHold = () => {
    if (!isHolding) return;
    resetHold();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const resetHold = () => {
    setIsHolding(false);
    if (hapticInterval.current) {
      clearInterval(hapticInterval.current);
    }
    Animated.timing(fillAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };

  const progressWidth = fillAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.container}>
      <TouchableWithoutFeedback
        onPressIn={startHold}
        onPressOut={cancelHold}
        disabled={disabled}
      >
        <View
          style={[
            styles.circleButton,
            disabled && styles.circleButtonDisabled,
            isHolding && styles.circleButtonHolding,
          ]}
        >
          <Ionicons
            name={isHolding ? 'finger-print' : 'checkmark-done'}
            size={36}
            color={COLORS.white}
          />
          <Text style={styles.buttonLabel}>
            {disabled ? 'DISABLED' : isHolding ? 'HOLDING...' : 'HOLD TO VOTE'}
          </Text>
        </View>
      </TouchableWithoutFeedback>

      <View style={styles.progressBarBg}>
        <Animated.View style={[styles.progressBarFill, { width: progressWidth }]} />
      </View>

      <Text style={styles.hintText}>
        {isHolding
          ? 'Hold for 2 seconds to seal ballot'
          : 'Press and hold button for 2 seconds to authenticate'}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: 14,
  },
  circleButton: {
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  circleButtonHolding: {
    backgroundColor: COLORS.primaryDark,
    transform: [{ scale: 0.95 }],
  },
  circleButtonDisabled: {
    backgroundColor: COLORS.surfaceLight,
  },
  buttonLabel: {
    color: COLORS.white,
    fontSize: 12.5,
    fontWeight: '800',
    marginTop: 6,
    letterSpacing: 0.5,
  },
  progressBarBg: {
    width: 200,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.surfaceLight,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
  hintText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    textAlign: 'center',
  },
});
