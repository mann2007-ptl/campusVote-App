import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Animated,
} from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  getCameraPermissionsAsync,
  requestCameraPermissionsAsync,
} from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics';
import { COLORS } from '../constants/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SCAN_BOX_SIZE = Math.min(SCREEN_WIDTH * 0.74, 270);

export const QrScannerModal = ({ visible, onClose, onScanSuccess }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [hasCamPermission, setHasCamPermission] = useState(false);
  const [scanned, setScanned] = useState(false);
  const scanLineAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setScanned(false);
      checkAndRequestPermission();
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanLineAnim, {
            toValue: SCAN_BOX_SIZE - 16,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(scanLineAnim, {
            toValue: 0,
            duration: 1500,
            useNativeDriver: true,
          }),
        ])
      ).start();
    }
  }, [visible]);

  useEffect(() => {
    if (permission?.granted) {
      setHasCamPermission(true);
    }
  }, [permission]);

  const checkAndRequestPermission = async () => {
    try {
      const current = await getCameraPermissionsAsync();
      if (current && current.granted) {
        setHasCamPermission(true);
        return;
      }
      const requested = await requestCameraPermissionsAsync();
      if (requested && requested.granted) {
        setHasCamPermission(true);
      }
    } catch {
      if (permission?.granted) {
        setHasCamPermission(true);
      }
    }
  };

  const handleManualPermission = async () => {
    try {
      const res = await requestCameraPermissionsAsync();
      if (res && res.granted) {
        setHasCamPermission(true);
      } else {
        const hookRes = await requestPermission();
        if (hookRes && hookRes.granted) {
          setHasCamPermission(true);
        }
      }
    } catch {
      const hookRes = await requestPermission();
      if (hookRes && hookRes.granted) {
        setHasCamPermission(true);
      }
    }
  };

  const handleBarCodeScanned = ({ data }) => {
    if (scanned) return;
    setScanned(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    let cleanCode = data ? String(data).trim() : '';
    if (cleanCode.includes('room=')) {
      cleanCode = cleanCode.split('room=')[1].split('&')[0];
    } else if (cleanCode.includes('/')) {
      const parts = cleanCode.split('/');
      cleanCode = parts[parts.length - 1];
    }

    setTimeout(() => {
      onScanSuccess(cleanCode.toUpperCase());
    }, 400);
  };

  if (!visible) return null;

  const isPermissionGranted = hasCamPermission || Boolean(permission?.granted);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Ionicons name="qr-code" size={18} color={COLORS.primary} />
              <Text style={styles.headerTitle}>Scan Room QR Code</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            Point camera at the Election Commissioner's room QR code to join instantly.
          </Text>

          <View style={styles.cameraFrame}>
            {isPermissionGranted ? (
              <CameraView
                style={styles.cameraFill}
                facing="back"
                barcodeScannerSettings={{
                  barcodeTypes: ['qr'],
                }}
                onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
              />
            ) : (
              <View style={styles.permissionFallback}>
                <Ionicons name="camera-outline" size={44} color={COLORS.primary} />
                <Text style={styles.permissionTitle}>Camera Access Required</Text>
                <Text style={styles.permissionMsg}>
                  Camera access is required to scan the classroom voting room QR code.
                </Text>
                <TouchableOpacity
                  style={styles.permissionBtn}
                  onPress={handleManualPermission}
                  activeOpacity={0.8}
                >
                  <Ionicons name="key-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.permissionBtnText}>Grant Camera Access</Text>
                </TouchableOpacity>
              </View>
            )}

            {isPermissionGranted && (
              <View pointerEvents="none" style={[styles.reticleBox, scanned && styles.reticleBoxScanned]}>
                <View style={[styles.corner, styles.cornerTL, scanned && styles.cornerScanned]} />
                <View style={[styles.corner, styles.cornerTR, scanned && styles.cornerScanned]} />
                <View style={[styles.corner, styles.cornerBL, scanned && styles.cornerScanned]} />
                <View style={[styles.corner, styles.cornerBR, scanned && styles.cornerScanned]} />

                {!scanned && (
                  <Animated.View
                    style={[
                      styles.laser,
                      { transform: [{ translateY: scanLineAnim }] },
                    ]}
                  />
                )}

                {scanned && (
                  <View style={styles.scannedCheckWrap}>
                    <Ionicons name="checkmark-circle" size={48} color={COLORS.emerald} />
                  </View>
                )}
              </View>
            )}
          </View>

          <View style={styles.hintBox}>
            <Ionicons name="information-circle-outline" size={16} color={COLORS.primary} />
            <Text style={styles.hintText}>
              Align the room QR code within the highlighted reticle
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  container: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 18,
    lineHeight: 18,
  },
  cameraFrame: {
    width: SCAN_BOX_SIZE,
    height: SCAN_BOX_SIZE,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000000',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#E2E8F0',
  },
  cameraFill: {
    width: '100%',
    height: '100%',
  },
  permissionFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: '#0F172A',
  },
  permissionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#F8FAFC',
    marginTop: 8,
    marginBottom: 4,
    textAlign: 'center',
  },
  permissionMsg: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginBottom: 14,
    lineHeight: 16,
  },
  permissionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  permissionBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  reticleBox: {
    position: 'absolute',
    width: SCAN_BOX_SIZE * 0.82,
    height: SCAN_BOX_SIZE * 0.82,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleBoxScanned: {
    borderColor: COLORS.emerald,
  },
  corner: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderColor: '#38BDF8',
  },
  cornerScanned: {
    borderColor: COLORS.emerald,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 6,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 6,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 6,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 6,
  },
  laser: {
    position: 'absolute',
    left: 4,
    right: 4,
    top: 0,
    height: 2.5,
    backgroundColor: '#38BDF8',
    borderRadius: 2,
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  scannedCheckWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 18,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  hintText: {
    fontSize: 12,
    color: COLORS.primary,
    fontWeight: '600',
  },
});

export default QrScannerModal;