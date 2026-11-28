import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Dimensions } from 'react-native';

const { width, height } = Dimensions.get('window');
const CONFETTI_COLORS = ['#FFD700', '#FF1493', '#00F2FE', '#7C5CFF', '#10B981', '#F59E0B'];
const NUM_CONFETTI = 35;

export const ConfettiView = () => {
  const particles = useRef(
    Array.from({ length: NUM_CONFETTI }).map(() => ({
      animY: new Animated.Value(-50),
      animX: new Animated.Value(Math.random() * width),
      rotate: new Animated.Value(0),
      size: Math.random() * 8 + 6,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      delay: Math.random() * 800,
      duration: Math.random() * 2000 + 2000,
    }))
  ).current;

  useEffect(() => {
    particles.forEach((p) => {
      Animated.loop(
        Animated.sequence([
          Animated.delay(p.delay),
          Animated.parallel([
            Animated.timing(p.animY, {
              toValue: height + 50,
              duration: p.duration,
              useNativeDriver: true,
            }),
            Animated.timing(p.rotate, {
              toValue: 1,
              duration: p.duration,
              useNativeDriver: true,
            }),
          ]),
        ])
      ).start();
    });
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {particles.map((p, i) => {
        const spin = p.rotate.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', '720deg'],
        });

        return (
          <Animated.View
            key={i}
            style={[
              styles.confetti,
              {
                width: p.size,
                height: p.size * 1.5,
                backgroundColor: p.color,
                transform: [
                  { translateX: p.animX },
                  { translateY: p.animY },
                  { rotate: spin },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  confetti: {
    position: 'absolute',
    borderRadius: 2,
  },
});
