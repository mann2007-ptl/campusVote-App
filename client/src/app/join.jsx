import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics';
import api, { apiV2 } from '../services/api';
import { COLORS } from '../constants/colors';
import { BrandLogo } from '../components/BrandLogo';
import { QrScannerModal } from '../components/QrScannerModal';

export default function JoinPinScreen() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [qrModalVisible, setQrModalVisible] = useState(false);

  const handleJoin = async (pinToUse) => {
    const code = (pinToUse || pin).trim().toUpperCase();
    setError('');

    if (code.length < 4) {
      setError('Please enter a valid election PIN code.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    setLoading(true);
    try {
      const res = await apiV2.post('/elections/join', { pin: code });
      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const election = res.data.election;
        if (res.data.hasVoted) {
          router.replace({ pathname: '/results', params: { id: election._id } });
        } else {
          router.replace({ pathname: '/candidates', params: { id: election._id } });
        }
      } else {
        setError(res.data?.message || 'Invalid election PIN.');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not find election with this PIN.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickQrDemo = () => {
    setPin('CV2026');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    handleJoin('CV2026');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <View style={styles.content}>
        <View style={styles.brandWrap}>
          <BrandLogo size="medium" showTagline={false} />
        </View>

        <Text style={styles.heading}>Enter Election Room PIN</Text>
        <Text style={styles.subheading}>
          Type the 6-character room code provided by your college election commission.
        </Text>

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={17} color={COLORS.rose} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.inputCard}>
          <TextInput
            style={styles.pinTextInput}
            placeholder="CV2026"
            placeholderTextColor={COLORS.textMuted}
            value={pin}
            onChangeText={(val) => {
              setPin(val.toUpperCase());
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
            maxLength={8}
            autoCapitalize="characters"
            autoCorrect={false}
          />
        </View>

        <TouchableOpacity
          style={styles.enterBtn}
          onPress={() => handleJoin()}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color={COLORS.white} size="small" />
          ) : (
            <>
              <Text style={styles.enterBtnText}>Enter Voting Booth</Text>
              <Ionicons name="arrow-forward" size={17} color={COLORS.white} />
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.qrScanActionBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setQrModalVisible(true);
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="camera-outline" size={19} color={COLORS.primary} />
          <Text style={styles.qrScanActionBtnText}>Scan Room QR Code</Text>
        </TouchableOpacity>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>QUICK DEMO</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity
          style={styles.demoBtn}
          onPress={handleQuickQrDemo}
          activeOpacity={0.7}
        >
          <Ionicons name="flash-outline" size={17} color={COLORS.primary} />
          <Text style={styles.demoBtnText}>Use Demo Election Code (CV2026)</Text>
        </TouchableOpacity>
      </View>

      <QrScannerModal
        visible={qrModalVisible}
        onClose={() => setQrModalVisible(false)}
        onScanSuccess={(code) => {
          setQrModalVisible(false);
          setPin(code);
          handleJoin(code);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandWrap: {
    marginBottom: 20,
  },
  heading: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  subheading: {
    color: COLORS.textSecondary,
    fontSize: 14.5,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 22,
    paddingHorizontal: 14,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.tintRose,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    width: '100%',
  },
  errorText: {
    color: COLORS.rose,
    fontSize: 13.5,
    fontWeight: '600',
    flex: 1,
  },
  inputCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  pinTextInput: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 4,
    textAlign: 'center',
  },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  enterBtnText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '800',
  },
  qrScanActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#EEF2FF',
    width: '100%',
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
  },
  qrScanActionBtnText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
    marginHorizontal: 12,
    letterSpacing: 0.8,
  },
  demoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  demoBtnText: {
    color: COLORS.primary,
    fontSize: 14.5,
    fontWeight: '700',
  },
});
