import * as ExpoHaptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

export const ImpactFeedbackStyle = {
  Light: ExpoHaptics.ImpactFeedbackStyle?.Light || 'light',
  Medium: ExpoHaptics.ImpactFeedbackStyle?.Medium || 'medium',
  Heavy: ExpoHaptics.ImpactFeedbackStyle?.Heavy || 'heavy',
};

export const NotificationFeedbackType = {
  Success: ExpoHaptics.NotificationFeedbackType?.Success || 'success',
  Warning: ExpoHaptics.NotificationFeedbackType?.Warning || 'warning',
  Error: ExpoHaptics.NotificationFeedbackType?.Error || 'error',
};

export const safeImpact = async (style = ImpactFeedbackStyle.Light) => {
  try {
    if (ExpoHaptics && ExpoHaptics.impactAsync) {
      await ExpoHaptics.impactAsync(style);
      return;
    }
  } catch {}
  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate(10);
    }
  } catch {}
};

export const safeNotification = async (type = NotificationFeedbackType.Success) => {
  try {
    if (ExpoHaptics && ExpoHaptics.notificationAsync) {
      await ExpoHaptics.notificationAsync(type);
      return;
    }
  } catch {}
  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate([0, 25, 40, 25]);
    }
  } catch {}
};

export const Haptics = {
  impactAsync: (style = ImpactFeedbackStyle.Light) => safeImpact(style),
  notificationAsync: (type = NotificationFeedbackType.Success) => safeNotification(type),
  ImpactFeedbackStyle,
  NotificationFeedbackType,
};

export default Haptics;
