import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
import MapView, { Marker, Region, UrlTile } from 'react-native-maps';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../tanstack/auth/AuthContext';
import { donationService } from '../../../tanstack/services/donationServices';
import VolunteerRequestCard, {
  getRequestString,
  getVolunteerRequests,
  VolunteerRequest,
} from './VolunteerRequestCard';

type Navigation = NativeStackNavigationProp<
  RootStackParamList,
  'VolunteerRequests'
>;

type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  title: string;
  location: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function getMapMarkers(requests: VolunteerRequest[]): MapMarker[] {
  return requests.flatMap((request, index) => {
    const coordinates = request.pickupCoordinates;
    if (!isRecord(coordinates)) {
      return [];
    }
    const lat = coordinates.lat;
    const lng = coordinates.lng;
    const id =
      getRequestString(request, ['_id', 'id', 'donationId', 'requestId']) ??
      `request-${index}`;
    const title =
      getRequestString(request, ['itemName', 'foodType', 'title']) ??
      'Food pickup';
    const location =
      getRequestString(request, ['pickupLocation', 'location']) ??
      'Pickup location not provided';
    return typeof lat === 'number' &&
      typeof lng === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lng)
      ? [{ id, lat, lng, title, location }]
      : [];
  });
}

export default function VolunteerRequests() {
  const navigation = useNavigation<Navigation>();
  const { token, role, isReady } = useAuth();
  const [requests, setRequests] = useState<VolunteerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [requestPage, setRequestPage] = useState(1);
  const [errorMessage, setErrorMessage] = useState('');
  const [mapLoading, setMapLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mapRef = useRef<MapView>(null);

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

  const loadRequests = useCallback(async () => {
    if (!token) {
      setErrorMessage('Sign in to browse nearby pickup requests.');
      setRequests([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setErrorMessage('');
    try {
      const response = await donationService.getAllDonations(token);
      const allRequests = getVolunteerRequests(response);
      setRequests(
        allRequests.filter(request => {
          const status = getRequestString(request, [
            'status',
            'donationStatus',
          ])?.toLowerCase();
          return status === 'verified' || status === 'pending pickup';
        }),
      );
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
      loadRequests().then(() => undefined);
    }, [loadRequests]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadRequests().then(() => undefined);
  };

  const handleAccept = async (request: VolunteerRequest) => {
    const requestId = getRequestString(request, [
      '_id',
      'id',
      'donationId',
      'requestId',
    ]);
    if (!token || !requestId) {
      setErrorMessage(
        requestId
          ? 'Sign in again before accepting a pickup request.'
          : 'This request is missing its ID and cannot be accepted.',
      );
      return;
    }

    setErrorMessage('');
    setAcceptingId(requestId);
    try {
      await donationService.acceptNearbyRequest(token, requestId);
      await loadRequests();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to accept this pickup request.',
      );
    } finally {
      setAcceptingId(null);
    }
  };

  const handleComplete = async (request: VolunteerRequest) => {
    const requestId = getRequestString(request, [
      '_id',
      'id',
      'donationId',
      'requestId',
    ]);
    if (!token || !requestId) {
      setErrorMessage(
        requestId
          ? 'Sign in again before confirming delivery.'
          : 'This request is missing its ID and cannot be completed.',
      );
      return;
    }

    setErrorMessage('');
    setAcceptingId(requestId);
    try {
      await donationService.updateDonationStatus(
        token,
        requestId,
        'Completed',
      );
      await loadRequests();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to confirm this delivery.',
      );
    } finally {
      setAcceptingId(null);
    }
  };

  const hasPermissionError =
    errorMessage.toLowerCase().includes('access') ||
    errorMessage.toLowerCase().includes('permission') ||
    errorMessage.includes('(403)');
  const mapMarkers = useMemo(() => getMapMarkers(requests), [requests]);
  const requestPageCount = Math.max(
    1,
    Math.ceil(requests.length / 5),
  );
  const requestItems = requests.slice(
    (requestPage - 1) * 5,
    requestPage * 5,
  );

  useEffect(() => {
    setRequestPage(page => Math.min(page, requestPageCount));
  }, [requestPageCount]);
  const selectedMarker =
    mapMarkers.find(marker => marker.id === selectedId) ?? mapMarkers[0];
  const initialRegion: Region = {
    latitude: selectedMarker?.lat ?? 43.6532,
    longitude: selectedMarker?.lng ?? -79.3832,
    latitudeDelta: 0.22,
    longitudeDelta: 0.22,
  };

  useEffect(() => {
    if (!selectedId && mapMarkers.length > 0) {
      setSelectedId(mapMarkers[0].id);
    } else if (
      selectedId &&
      !mapMarkers.some(marker => marker.id === selectedId)
    ) {
      setSelectedId(mapMarkers[0]?.id ?? null);
    }
  }, [mapMarkers, selectedId]);

  const selectRequest = (requestId: string) => {
    setSelectedId(requestId);
    const marker = mapMarkers.find(item => item.id === requestId);
    if (marker) {
      mapRef.current?.animateToRegion(
        {
          latitude: marker.lat,
          longitude: marker.lng,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08,
        },
        300,
      );
    }
  };

  const showAll = () => {
    if (mapMarkers.length === 1) {
      selectRequest(mapMarkers[0].id);
      return;
    }
    if (mapMarkers.length > 1) {
      mapRef.current?.fitToCoordinates(
        mapMarkers.map(marker => ({
          latitude: marker.lat,
          longitude: marker.lng,
        })),
        {
          edgePadding: { top: 55, right: 55, bottom: 55, left: 55 },
          animated: true,
        },
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F5EF" />
      <View style={styles.topBar}>
        <View style={styles.brandMark}>
          <MaterialDesignIcons name="heart-pulse" size={19} color="#26734D" />
        </View>
        <View style={styles.brandGroup}>
          <Text style={styles.brand}>Vitality Logistics</Text>
          <Text style={styles.brandCaption}>VOLUNTEER WORKSPACE</Text>
        </View>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>V</Text>
        </View>
      </View>

      <View style={styles.pageTabs}>
        <Pressable
          style={({ pressed }) => [styles.pageTab, pressed && styles.pressed]}
          onPress={() => navigation.navigate('VolunteerDashboard')}
          accessibilityRole="button"
        >
          <MaterialDesignIcons
            name="view-dashboard-outline"
            size={17}
            color="#52615B"
          />
          <Text style={styles.pageTabText}>Dashboard</Text>
        </Pressable>
        <View style={[styles.pageTab, styles.pageTabActive]}>
          <MaterialDesignIcons
            name="map-marker-radius-outline"
            size={17}
            color="#FFFFFF"
          />
          <Text style={styles.pageTabTextActive}>Nearby Requests</Text>
        </View>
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
        <View style={styles.pageIntro}>
          <Text style={styles.eyebrow}>HELP YOUR COMMUNITY</Text>
          <Text style={styles.title}>Nearby Requests</Text>
          <Text style={styles.subtitle}>
            Find available food pickups and accept a request to help deliver it.
          </Text>
        </View>

        <View style={styles.listHeading}>
          <View>
            <Text style={styles.sectionTitle}>Available pickups</Text>
            <Text style={styles.sectionSubtitle}>
              {loading
                ? 'Checking for nearby donations...'
                : `${requests.length} ${
                    requests.length === 1 ? 'request' : 'requests'
                  }`}
            </Text>
          </View>

          <MaterialDesignIcons
            name="map-marker-radius-outline"
            size={22}
            color="#00805A"
          />
        </View>

        <View style={styles.mapCard}>
          <View style={styles.mapHeader}>
            <View>
              <Text style={styles.mapTitle}>Pickup map</Text>
              <Text style={styles.mapSubtitle}>
                {mapMarkers.length
                  ? `${mapMarkers.length} pickup ${
                      mapMarkers.length === 1 ? 'location' : 'locations'
                    }`
                  : 'Map centered on Toronto'}
              </Text>
            </View>
            <MaterialDesignIcons
              name="map-marker-radius-outline"
              size={22}
              color="#00805A"
            />
          </View>
          <View style={styles.mapContainer}>
            {mapLoading ? (
              <View style={styles.mapLoading}>
                <ActivityIndicator size="small" color="#00805A" />
              </View>
            ) : null}
            <MapView
              ref={mapRef}
              style={styles.map}
              initialRegion={initialRegion}
              mapType="none"
              showsCompass
              showsScale
              onMapReady={() => setMapLoading(false)}
            >
              <UrlTile
                urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                maximumZ={19}
                flipY={false}
              />
              {mapMarkers.map(marker => (
                <Marker
                  key={marker.id}
                  coordinate={{
                    latitude: marker.lat,
                    longitude: marker.lng,
                  }}
                  pinColor={
                    selectedId === marker.id ? '#B65C20' : '#26734D'
                  }
                  title={marker.title}
                  description={marker.location}
                  onPress={() => selectRequest(marker.id)}
                />
              ))}
            </MapView>
            <Text style={styles.mapAttribution}>
              © OpenStreetMap contributors
            </Text>
          </View>
          {selectedMarker ? (
            <View style={styles.selectedDetails}>
              <Text style={styles.selectedTitle}>{selectedMarker.title}</Text>
              <Text style={styles.selectedLocation}>
                {selectedMarker.location}
              </Text>
            </View>
          ) : null}
          <Pressable
            style={[
              styles.showAllButton,
              mapMarkers.length === 0 && styles.showAllButtonDisabled,
            ]}
            disabled={mapMarkers.length === 0}
            onPress={showAll}
            accessibilityRole="button"
          >
            <Text style={styles.showAllButtonText}>Show all donations</Text>
          </Pressable>
        </View>

        {errorMessage ? (
          <View style={styles.errorCard}>
            <MaterialDesignIcons
              name="cloud-alert-outline"
              size={22}
              color="#C66A2C"
            />
            <View style={styles.errorCopy}>
              <Text style={styles.errorTitle}>
                {hasPermissionError
                  ? 'Your account cannot access these requests'
                  : 'Requests could not be loaded'}
              </Text>
              <Text style={styles.errorText}>{errorMessage}</Text>
              <Text style={styles.errorHint}>
                {hasPermissionError
                  ? 'Check that your volunteer account is verified. If it is, the server must allow volunteer accounts to access nearby donations.'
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

        {loading && requests.length === 0 ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color="#00805A" />
            <View style={styles.loadingCopy}>
              <Text style={styles.loadingTitle}>Loading nearby requests</Text>
              <Text style={styles.loadingText}>
                Connecting to the food rescue network...
              </Text>
            </View>
          </View>
        ) : null}

        {requestItems.map((request, index) => {
          const requestId = getRequestString(request, [
            '_id',
            'id',
            'donationId',
            'requestId',
          ]);
          return (
            <VolunteerRequestCard
              key={requestId ?? `nearby-request-${index}`}
              request={request}
              index={index}
              onAccept={() => handleAccept(request)}
              isAccepting={acceptingId === requestId}
              isSelected={selectedId === requestId}
              onSelect={() => requestId && selectRequest(requestId)}
              onComplete={() => handleComplete(request)}
            />
          );
        })}

        {requestPageCount > 1 ? (
          <View style={styles.pagination}>
            <Pressable
              style={[
                styles.pageButton,
                requestPage === 1 && styles.pageButtonDisabled,
              ]}
              disabled={requestPage === 1}
              onPress={() =>
                setRequestPage(page => Math.max(1, page - 1))
              }
            >
              <Text style={styles.pageButtonText}>Previous</Text>
            </Pressable>
            <Text style={styles.pageLabel}>
              Page {requestPage} of {requestPageCount}
            </Text>
            <Pressable
              style={[
                styles.pageButton,
                requestPage === requestPageCount &&
                  styles.pageButtonDisabled,
              ]}
              disabled={requestPage === requestPageCount}
              onPress={() =>
                setRequestPage(page =>
                  Math.min(requestPageCount, page + 1),
                )
              }
            >
              <Text style={styles.pageButtonText}>Next</Text>
            </Pressable>
          </View>
        ) : null}

        {!loading && requests.length === 0 && !errorMessage ? (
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
  pageTabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E9EDEC',
  },
  mapCard: {
    marginBottom: 12,
    padding: 13,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEF1F2',
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 12,
  },
  pageButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#E2EDDF',
  },
  pageButtonDisabled: {
    opacity: 0.45,
  },
  pageButtonText: {
    color: '#26734D',
    fontSize: 11,
    fontWeight: '700',
  },
  pageLabel: {
    color: '#69766E',
    fontSize: 11,
  },
  mapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  mapTitle: {
    color: '#293430',
    fontSize: 13,
    fontWeight: '800',
  },
  mapSubtitle: {
    color: '#727C79',
    fontSize: 10,
    marginTop: 3,
  },
  mapContainer: {
    height: 250,
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: '#E9EEE9',
  },
  map: {
    flex: 1,
    backgroundColor: '#E9EEE9',
  },
  mapLoading: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  mapAttribution: {
    position: 'absolute',
    right: 6,
    bottom: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.86)',
    color: '#68736F',
    fontSize: 8,
  },
  selectedDetails: {
    marginTop: 10,
    padding: 10,
    borderRadius: 9,
    backgroundColor: '#F7F5EF',
  },
  selectedTitle: {
    color: '#293430',
    fontSize: 12,
    fontWeight: '800',
  },
  selectedLocation: {
    color: '#68736F',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 3,
  },
  showAllButton: {
    height: 38,
    marginTop: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0F5EC',
  },
  showAllButtonDisabled: {
    opacity: 0.5,
  },
  showAllButtonText: {
    color: '#007B54',
    fontSize: 11,
    fontWeight: '800',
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
  content: {
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 19,
    paddingBottom: 30,
  },
  pageIntro: {
    marginBottom: 20,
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
  listHeading: {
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
  errorHint: {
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
