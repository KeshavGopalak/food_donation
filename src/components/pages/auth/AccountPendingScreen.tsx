import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import AuthScreenLayout from './AuthScreenLayout';
import { AuthStyles as styles } from '../../../styles/AuthStyles';
import { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../tanstack/auth/AuthContext';
import {
  getAccountRole,
  getVolunteerReviewState,
} from '../../../tanstack/services/authServices';
import { profileService } from '../../../tanstack/services/profileServices';

type Navigation = NativeStackNavigationProp<
  RootStackParamList,
  'AccountPending'
>;

export default function AccountPendingScreen() {
  const navigation = useNavigation<Navigation>();
  const { token, logout } = useAuth();
  const [isChecking, setIsChecking] = useState(false);
  const [message, setMessage] = useState('');

  const checkStatus = async () => {
    if (!token) {
      setMessage('Your session has expired. Please sign in again.');
      return;
    }

    setIsChecking(true);
    setMessage('');
    try {
      const profile = await profileService.getProfile(token);
      const role = getAccountRole(profile);
      if (
        role === 'donor' ||
        (role === 'volunteer' &&
          getVolunteerReviewState(profile) === 'approved')
      ) {
        navigation.replace(
          role === 'volunteer' ? 'VolunteerDashboard' : 'UserDashboard',
        );
        return;
      }

      setMessage(
        'Your profile is still awaiting approval. Please check again later.',
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to check your status. Please try again.',
      );
    } finally {
      setIsChecking(false);
    }
  };

  const logOut = async () => {
    try {
      await logout();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? `Unable to log out: ${error.message}`
          : 'Unable to log out. Please try again.',
      );
    } finally {
      navigation.replace('Login');
    }
  };

  return (
    <AuthScreenLayout activePage="AccountPending">
      <View style={styles.form}>
        <View style={styles.formEyebrow}>
          <View style={styles.formEyebrowDot} />
          <Text style={styles.formEyebrowText}>ACCOUNT REVIEW</Text>
        </View>
        <Text style={styles.title}>Account approval pending</Text>
        <Text style={styles.subtitle}>
          An admin needs to verify your volunteer profile before you can continue.
        </Text>

        <View style={pendingStyles.statusCard}>
          <View style={pendingStyles.statusIcon}>
            <MaterialDesignIcons
              name="clock-outline"
              size={24}
              color="#26734D"
            />
          </View>
          <View style={pendingStyles.statusCopy}>
            <Text style={pendingStyles.statusTitle}>Review in progress</Text>
            <Text style={pendingStyles.statusDescription}>
              We&apos;ll take you to your dashboard as soon as your account is
              approved.
            </Text>
          </View>
        </View>

        {message ? (
          <Text style={pendingStyles.message} accessibilityRole="alert">
            {message}
          </Text>
        ) : null}

        <Pressable
          style={[
            styles.primaryButton,
            isChecking && styles.primaryButtonDisabled,
          ]}
          disabled={isChecking}
          onPress={checkStatus}
          accessibilityRole="button"
        >
          {isChecking ? (
            <ActivityIndicator color="#173F32" />
          ) : (
            <Text style={styles.primaryButtonText}>Check status</Text>
          )}
        </Pressable>

        <Pressable
          style={pendingStyles.secondaryButton}
          onPress={logOut}
          accessibilityRole="button"
        >
          <Text style={pendingStyles.secondaryButtonText}>Back to login</Text>
        </Pressable>
      </View>
    </AuthScreenLayout>
  );
}

const pendingStyles = StyleSheet.create({
  statusCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 13,
    padding: 16,
    marginBottom: 18,
    borderRadius: 14,
    backgroundColor: '#F7F5EF',
    borderWidth: 1,
    borderColor: '#E4E2D9',
  },
  statusIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E2EDDF',
  },
  statusCopy: {
    flex: 1,
  },
  statusTitle: {
    color: '#1C2C25',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  statusDescription: {
    color: '#69766E',
    fontSize: 13,
    lineHeight: 20,
  },
  message: {
    color: '#69766E',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 10,
  },
  secondaryButton: {
    height: 48,
    borderWidth: 1,
    borderColor: '#E4E2D9',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFEFB',
    marginTop: 12,
  },
  secondaryButtonText: {
    color: '#26734D',
    fontSize: 15,
    fontWeight: '600',
  },
});
