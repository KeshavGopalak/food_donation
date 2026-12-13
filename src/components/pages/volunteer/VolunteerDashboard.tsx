import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../../tanstack/auth/AuthContext';
import { donationService } from '../../../tanstack/services/donationServices';
import { RootStackParamList } from '../../../navigation/types';
import VolunteerRequestCard, {
  getRequestString,
  getVolunteerRequests,
} from './VolunteerRequestCard';

type Navigation = NativeStackNavigationProp<
  RootStackParamList,
  'VolunteerDashboard'
>;

type DashboardData = {
  requests: ReturnType<typeof getVolunteerRequests>;
};

function MetricCard({
  label,
  value,
  icon,
  tint,
  color,
}: {
  label: string;
  value: string;
  icon: React.ComponentProps<typeof MaterialDesignIcons>['name'];
  tint: string;
  color: string;
}) {
  return (
    <View style={styles.metricCard}>
      <View style={[styles.metricIcon, { backgroundColor: tint }]}>
        <MaterialDesignIcons name={icon} size={19} color={color} />
      </View>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

export default function VolunteerDashboard() {
  const navigation = useNavigation<Navigation>();
  const { token, role, isReady } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (isReady && role !== 'volunteer') {
      navigation.replace(
        role === 'donor'
          ? 'UserDashboard'
          : role === 'admin'
          ? 'AdminDashboard'
          : 'Login',
      );
    }
  }, [isReady, navigation, role]);

  const loadDashboard = useCallback(async () => {
    if (!token) {
      setDashboard(null);
      setErrorMessage('Sign in to view your volunteer dashboard.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setErrorMessage('');
    try {
      const requestResponse = await donationService.getNearbyRequests(token);
      setDashboard({ requests: getVolunteerRequests(requestResponse) });
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to load nearby pickup requests.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadDashboard().then(() => undefined);
    }, [loadDashboard]),
  );

  const profileName = 'Volunteer';

  const handleRefresh = () => {
    setRefreshing(true);
    loadDashboard().then(() => undefined);
  };

  const hasPermissionError =
    errorMessage.toLowerCase().includes('permission') ||
    errorMessage.toLowerCase().includes('access') ||
    errorMessage.includes('(403)');

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F5EF" />
      <View style={styles.topBar}>
        <View style={styles.brandMark}>
          <MaterialDesignIcons
            name="heart-pulse"
            size={19}
            color="#26734D"
          />
        </View>
        <View style={styles.brandGroup}>
          <Text style={styles.brand}>Vitality Logistics</Text>
          <Text style={styles.brandCaption}>VOLUNTEER WORKSPACE</Text>
        </View>
        <Pressable
          style={styles.avatar}
          onPress={() => navigation.navigate('UserProfile')}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
        >
          <Text style={styles.avatarText}>
            {String(profileName).charAt(0).toUpperCase()}
          </Text>
        </Pressable>
      </View>
      <View style={styles.pageTabs}>
        <View style={[styles.pageTab, styles.pageTabActive]}>
          <MaterialDesignIcons
            name="view-dashboard-outline"
            size={17}
            color="#FFFFFF"
          />
          <Text style={styles.pageTabTextActive}>Dashboard</Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.pageTab, pressed && styles.pressed]}
          onPress={() => navigation.navigate('VolunteerRequests')}
          accessibilityRole="button"
        >
          <MaterialDesignIcons
            name="map-marker-radius-outline"
            size={17}
            color="#52615B"
          />
          <Text style={styles.pageTabText}>Nearby Requests</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#00805A"
          />
        }
      >
        <View style={styles.welcome}>
          <Text style={styles.eyebrow}>YOUR IMPACT, IN MOTION</Text>
          <Text style={styles.title}>Welcome, {profileName}</Text>
          <Text style={styles.subtitle}>
            Here&apos;s your volunteer activity and nearby pickup requests.
          </Text>
        </View>

        <View style={styles.metrics}>
          <MetricCard
            label="Total deliveries"
            value="—"
            icon="truck-delivery-outline"
            tint="#E0F5EC"
            color="#00805A"
          />
          <MetricCard
            label="Distance covered"
            value="—"
            icon="map-marker-distance"
            tint="#E9F0FF"
            color="#3676D9"
          />
          <MetricCard
            label="Meals saved"
            value="—"
            icon="hand-heart-outline"
            tint="#FFF2D3"
            color="#C66A2C"
          />
          <MetricCard
            label="Volunteer points"
            value="—"
            icon="star-outline"
            tint="#EEE7FF"
            color="#7652C8"
          />
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Nearby pickup requests</Text>
            <Text style={styles.sectionSubtitle}>
              {dashboard
                ? `${dashboard.requests.length} available ${
                    dashboard.requests.length === 1 ? 'request' : 'requests'
                  }`
                : 'Loading available requests'}
            </Text>
          </View>
          <MaterialDesignIcons
            name="map-marker-radius-outline"
            size={22}
            color="#00805A"
          />
        </View>

        {errorMessage ? (
          <View style={styles.errorCard}>
            <MaterialDesignIcons
              name="cloud-alert-outline"
              size={22}
              color="#C66A2C"
            />
            <View style={styles.errorCopy}>
              <Text style={styles.errorTitle}>Some data could not be loaded</Text>
              <Text style={styles.errorText}>{errorMessage}</Text>
              <Text style={styles.coldStartHint}>
                {hasPermissionError
                  ? 'Check that your volunteer account is verified. If it is, the server must allow volunteers to access nearby donations.'
                  : 'The service may be starting up. Try again in a moment.'}
              </Text>
            </View>
            <Pressable
              style={styles.retryButton}
              onPress={handleRefresh}
              accessibilityRole="button"
            >
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && !dashboard ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color="#00805A" />
            <View style={styles.loadingCopy}>
              <Text style={styles.loadingTitle}>Loading your dashboard</Text>
              <Text style={styles.loadingText}>
                Connecting to the food rescue network...
              </Text>
            </View>
          </View>
        ) : null}

        {dashboard?.requests.map((request, index) => (
          <VolunteerRequestCard
            key={
              getRequestString(request, [
                '_id',
                'id',
                'donationId',
                'requestId',
              ]) ??
              `nearby-request-${index}`
            }
            request={request}
            index={index}
          />
        ))}

        {!loading && dashboard && dashboard.requests.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <MaterialDesignIcons
                name="food-off-outline"
                size={24}
                color="#00805A"
              />
            </View>
            <Text style={styles.emptyTitle}>No nearby requests right now</Text>
            <Text style={styles.emptyText}>
              Pull down to check again. New pickup opportunities will appear
              here.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F7F5EF',
  },
  topBar: {
    minHeight: 62,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E9EDEC',
  },
  pageTabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E9EDEC',
  },
  pageTab: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  pageTabActive: {
    backgroundColor: '#00B9D6',
  },
  pageTabText: {
    color: '#52615B',
    fontSize: 11,
    fontWeight: '700',
  },
  pageTabTextActive: {
    color: '#073344',
    fontSize: 11,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.75,
  },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#E0F5EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandGroup: {
    flex: 1,
    marginLeft: 9,
  },
  brand: {
    color: '#1E2B27',
    fontSize: 14,
    fontWeight: '800',
  },
  brandCaption: {
    color: '#00805A',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#007B54',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  content: {
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 19,
    paddingBottom: 30,
  },
  welcome: {
    marginBottom: 16,
  },
  eyebrow: {
    color: '#00805A',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: '#17221F',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 5,
  },
  subtitle: {
    color: '#68736F',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 23,
  },
  metricCard: {
    width: '48.5%',
    minHeight: 112,
    padding: 13,
    marginBottom: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEF1F2',
    shadowColor: '#17372D',
    shadowOpacity: 0.06,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  metricIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    color: '#1A2622',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    marginTop: 8,
  },
  metricLabel: {
    color: '#6A7471',
    fontSize: 10,
    marginTop: 2,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: '#1B2723',
    fontSize: 15,
    fontWeight: '800',
  },
  sectionSubtitle: {
    color: '#7A8380',
    fontSize: 10,
    marginTop: 3,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    marginBottom: 10,
    borderRadius: 11,
    backgroundColor: '#FFF8EA',
    borderWidth: 1,
    borderColor: '#F2E0BE',
  },
  errorCopy: {
    flex: 1,
    marginHorizontal: 9,
  },
  errorTitle: {
    color: '#49351F',
    fontSize: 11,
    fontWeight: '800',
  },
  errorText: {
    color: '#735C3F',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 3,
  },
  coldStartHint: {
    color: '#8C6819',
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
  },
  retryButton: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  retryText: {
    color: '#007B54',
    fontSize: 10,
    fontWeight: '800',
  },
  loadingCard: {
    minHeight: 80,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEF1F2',
  },
  loadingCopy: {
    marginLeft: 12,
  },
  loadingTitle: {
    color: '#293430',
    fontSize: 12,
    fontWeight: '800',
  },
  loadingText: {
    color: '#727C79',
    fontSize: 10,
    marginTop: 4,
  },
  emptyCard: {
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEF1F2',
  },
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#E0F5EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: '#293430',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 11,
  },
  emptyText: {
    color: '#727C79',
    fontSize: 10,
    lineHeight: 15,
    textAlign: 'center',
    marginTop: 5,
  },
});
