import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../tanstack/auth/AuthContext';
import {
  adminService,
  getAdminUsers,
} from '../../../tanstack/services/adminServices';
import {
  donationService,
  DonationStatus,
} from '../../../tanstack/services/donationServices';
import {
  getRequestString,
  getVolunteerRequests,
  VolunteerRequest,
} from '../volunteer/VolunteerRequestCard';

type Navigation = NativeStackNavigationProp<
  RootStackParamList,
  'AdminDashboard'
>;
type Filter = 'All' | 'Needs review' | 'Reviewed';

const REVIEW_PAGE_SIZE = 8;
const HISTORY_PAGE_SIZE = 5;

function getDonationStatus(donation: VolunteerRequest): string {
  return (
    getRequestString(donation, ['status', 'donationStatus']) ??
    'Status unavailable'
  );
}

function getDonationId(donation: VolunteerRequest): string | undefined {
  return getRequestString(donation, [
    '_id',
    'id',
    'donationId',
    'requestId',
  ]);
}

function getUserId(user: Record<string, unknown>): string | undefined {
  return getRequestString(user, ['_id', 'id', 'userId', 'donorId']);
}

function Pagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  if (pageCount <= 1) {
    return null;
  }
  return (
    <View style={styles.pagination}>
      <Pressable
        style={[
          styles.pageButton,
          page === 1 && styles.pageButtonDisabled,
        ]}
        disabled={page === 1}
        onPress={() => onChange(page - 1)}
      >
        <Text style={styles.pageButtonText}>Previous</Text>
      </Pressable>
      <Text style={styles.pageLabel}>
        Page {page} of {pageCount}
      </Text>
      <Pressable
        style={[
          styles.pageButton,
          page === pageCount && styles.pageButtonDisabled,
        ]}
        disabled={page === pageCount}
        onPress={() => onChange(page + 1)}
      >
        <Text style={styles.pageButtonText}>Next</Text>
      </Pressable>
    </View>
  );
}

export default function AdminDashboard() {
  const navigation = useNavigation<Navigation>();
  const { token, role, isReady } = useAuth();
  const [tab, setTab] = useState<'Review' | 'Users'>('Review');
  const [filter, setFilter] = useState<Filter>('All');
  const [donations, setDonations] = useState<VolunteerRequest[]>([]);
  const [users, setUsers] = useState<Record<string, unknown>[]>([]);
  const [history, setHistory] = useState<VolunteerRequest[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [reviewPage, setReviewPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (isReady && role !== 'admin') {
      navigation.replace(
        role === 'volunteer'
          ? 'VolunteerDashboard'
          : role === 'donor'
          ? 'UserDashboard'
          : 'Login',
      );
    }
  }, [isReady, navigation, role]);

  const loadData = useCallback(async () => {
    if (!token) {
      setErrorMessage('Sign in as an admin to review donations.');
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setErrorMessage('');
    try {
      const [donationResponse, userResponse] = await Promise.all([
        donationService.getAllDonations(token),
        adminService.getUsers(token),
      ]);
      setDonations(getVolunteerRequests(donationResponse));
      setUsers(getAdminUsers(userResponse));
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to load admin data.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  const loadHistory = useCallback(async () => {
    if (!token || !selectedUserId) {
      setHistory([]);
      return;
    }
    try {
      const response = await donationService.getDonationsByDonor(
        token,
        selectedUserId,
      );
      setHistory(getVolunteerRequests(response));
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to load donation history.',
      );
    }
  }, [selectedUserId, token]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadData().then(() => undefined);
    }, [loadData]),
  );

  useEffect(() => {
    loadHistory().then(() => undefined);
  }, [loadHistory]);

  const filteredDonations = useMemo(() => {
    if (filter === 'Needs review') {
      return donations.filter(
        donation => getDonationStatus(donation) === 'Available',
      );
    }
    if (filter === 'Reviewed') {
      return donations.filter(
        donation => getDonationStatus(donation) !== 'Available',
      );
    }
    return donations;
  }, [donations, filter]);

  const reviewPageCount = Math.max(
    1,
    Math.ceil(filteredDonations.length / REVIEW_PAGE_SIZE),
  );
  const historyPageCount = Math.max(
    1,
    Math.ceil(history.length / HISTORY_PAGE_SIZE),
  );

  useEffect(() => {
    setReviewPage(page => Math.min(page, reviewPageCount));
  }, [reviewPageCount]);

  useEffect(() => {
    setHistoryPage(page => Math.min(page, historyPageCount));
  }, [historyPageCount]);

  const verifyDonation = async (donation: VolunteerRequest) => {
    const id = getDonationId(donation);
    if (!token || !id) {
      setErrorMessage('This donation cannot be verified.');
      return;
    }
    setVerifyingId(id);
    setErrorMessage('');
    try {
      await donationService.updateDonationStatus(
        token,
        id,
        'Verified' as DonationStatus,
      );
      await Promise.all([loadData(), loadHistory()]);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to verify this donation.',
      );
    } finally {
      setVerifyingId(null);
    }
  };

  const reviewItems = filteredDonations.slice(
    (reviewPage - 1) * REVIEW_PAGE_SIZE,
    reviewPage * REVIEW_PAGE_SIZE,
  );
  const historyItems = history.slice(
    (historyPage - 1) * HISTORY_PAGE_SIZE,
    historyPage * HISTORY_PAGE_SIZE,
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadData().then(() => undefined);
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
          <Text style={styles.brandCaption}>ADMIN WORKSPACE</Text>
        </View>
        <Pressable
          style={styles.avatar}
          onPress={() => navigation.navigate('UserProfile')}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
        >
          <Text style={styles.avatarText}>A</Text>
        </Pressable>
      </View>

      <View style={styles.tabs}>
        {(['Review', 'Users'] as const).map(item => (
          <Pressable
            key={item}
            style={[styles.tab, tab === item && styles.tabActive]}
            onPress={() => setTab(item)}
          >
            <Text
              style={[styles.tabText, tab === item && styles.tabTextActive]}
            >
              {item === 'Review' ? 'Donation review' : 'User history'}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        {errorMessage ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color="#26734D" />
            <Text style={styles.loadingText}>Loading admin data...</Text>
          </View>
        ) : tab === 'Review' ? (
          <>
            <Text style={styles.title}>Donation review</Text>
            <Text style={styles.subtitle}>
              Verify incoming donations before volunteers can accept them.
            </Text>
            <View style={styles.filters}>
              {(['All', 'Needs review', 'Reviewed'] as Filter[]).map(item => (
                <Pressable
                  key={item}
                  style={[
                    styles.filterButton,
                    filter === item && styles.filterButtonActive,
                  ]}
                  onPress={() => {
                    setFilter(item);
                    setReviewPage(1);
                  }}
                >
                  <Text
                    style={[
                      styles.filterText,
                      filter === item && styles.filterTextActive,
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              ))}
            </View>
            {reviewItems.map((donation, index) => {
              const id = getDonationId(donation);
              const status = getDonationStatus(donation);
              return (
                <View
                  key={id ?? `review-${index}`}
                  style={styles.donationCard}
                >
                  <View style={styles.cardHeader}>
                    <View>
                      <Text style={styles.cardTitle}>
                        {getRequestString(donation, [
                          'itemName',
                          'foodType',
                          'title',
                        ]) ?? 'Food donation'}
                      </Text>
                      <Text style={styles.cardLocation}>
                        {getRequestString(donation, [
                          'pickupLocation',
                          'location',
                        ]) ?? 'Location unavailable'}
                      </Text>
                    </View>
                    <Text style={styles.status}>{status}</Text>
                  </View>
                  {status === 'Available' ? (
                    <Pressable
                      style={[
                        styles.verifyButton,
                        verifyingId === id && styles.verifyButtonDisabled,
                      ]}
                      disabled={verifyingId === id}
                      onPress={() => verifyDonation(donation)}
                    >
                      <Text style={styles.verifyButtonText}>
                        {verifyingId === id ? 'Verifying...' : 'Verify donation'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            {reviewItems.length === 0 ? (
              <Text style={styles.emptyText}>No donations match this filter.</Text>
            ) : null}
            <Pagination
              page={reviewPage}
              pageCount={reviewPageCount}
              onChange={setReviewPage}
            />
          </>
        ) : (
          <>
            <Text style={styles.title}>User donation history</Text>
            <Text style={styles.subtitle}>
              Select a user to view a contained, paginated history.
            </Text>
            {users.map((user, index) => {
              const id = getUserId(user);
              return (
                <Pressable
                  key={id ?? `user-${index}`}
                  style={[
                    styles.userCard,
                    selectedUserId === id && styles.userCardActive,
                  ]}
                  onPress={() => {
                    setHistory([]);
                    setSelectedUserId(id ?? null);
                    setHistoryPage(1);
                  }}
                >
                  <Text style={styles.userName}>
                    {getRequestString(user, ['name', 'fullName']) ?? 'User'}
                  </Text>
                  <Text style={styles.userEmail}>
                    {getRequestString(user, ['email']) ?? 'Email unavailable'}
                  </Text>
                </Pressable>
              );
            })}
            {selectedUserId ? (
              <ScrollView
                style={styles.historyArea}
                nestedScrollEnabled
                showsVerticalScrollIndicator
              >
                {historyItems.map((donation, index) => {
                  const id = getDonationId(donation);
                  const status = getDonationStatus(donation);
                  return (
                    <View
                      key={id ?? `history-${index}`}
                      style={styles.historyCard}
                    >
                      <Text style={styles.cardTitle}>
                        {getRequestString(donation, [
                          'itemName',
                          'foodType',
                          'title',
                        ]) ?? 'Food donation'}
                      </Text>
                      <Text style={styles.cardLocation}>{status}</Text>
                      {status === 'Available' ? (
                        <Pressable
                          style={styles.verifyButton}
                          onPress={() => verifyDonation(donation)}
                        >
                          <Text style={styles.verifyButtonText}>
                            Verify donation
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
                {historyItems.length === 0 ? (
                  <Text style={styles.emptyText}>
                    This user has no donation history.
                  </Text>
                ) : null}
                <Pagination
                  page={historyPage}
                  pageCount={historyPageCount}
                  onChange={setHistoryPage}
                />
              </ScrollView>
            ) : (
              <Text style={styles.emptyText}>Select a user to view history.</Text>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F7F5EF' },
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
    backgroundColor: '#E2EDDF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandGroup: { flex: 1, marginLeft: 9 },
  brand: { color: '#1C2C25', fontSize: 14, fontWeight: '800' },
  brandCaption: {
    color: '#26734D',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#26734D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#FFFFFF',
  },
  tab: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  tabActive: { backgroundColor: '#26734D' },
  tabText: { color: '#52615B', fontSize: 11, fontWeight: '700' },
  tabTextActive: { color: '#FFFFFF' },
  content: {
    width: '100%',
    maxWidth: 900,
    alignSelf: 'center',
    padding: 16,
    paddingBottom: 30,
  },
  title: {
    color: '#1C2C25',
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 5,
  },
  subtitle: {
    color: '#69766E',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 15,
  },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  filterButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E2D9',
  },
  filterButtonActive: { backgroundColor: '#26734D', borderColor: '#26734D' },
  filterText: { color: '#52615B', fontSize: 11, fontWeight: '700' },
  filterTextActive: { color: '#FFFFFF' },
  donationCard: {
    padding: 13,
    marginBottom: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E2D9',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: {
    color: '#1C2C25',
    fontSize: 13,
    fontWeight: '800',
  },
  cardLocation: {
    color: '#69766E',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  status: {
    color: '#8C6819',
    fontSize: 10,
    fontWeight: '700',
  },
  verifyButton: {
    height: 38,
    marginTop: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8C968',
  },
  verifyButtonDisabled: { opacity: 0.6 },
  verifyButtonText: {
    color: '#173F32',
    fontSize: 12,
    fontWeight: '800',
  },
  userCard: {
    padding: 13,
    marginBottom: 8,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E2D9',
  },
  userCardActive: { borderColor: '#26734D', borderWidth: 2 },
  userName: { color: '#1C2C25', fontSize: 13, fontWeight: '800' },
  userEmail: { color: '#69766E', fontSize: 11, marginTop: 3 },
  historyArea: {
    maxHeight: 420,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#E9EEE2',
  },
  historyCard: {
    padding: 12,
    marginBottom: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  pageButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#E2EDDF',
  },
  pageButtonDisabled: { opacity: 0.45 },
  pageButtonText: { color: '#26734D', fontSize: 11, fontWeight: '700' },
  pageLabel: { color: '#69766E', fontSize: 11 },
  errorCard: {
    padding: 12,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: '#FCE9D6',
  },
  errorText: { color: '#A33D32', fontSize: 12, lineHeight: 18 },
  loading: { alignItems: 'center', paddingVertical: 30, gap: 8 },
  loadingText: { color: '#69766E', fontSize: 12 },
  emptyText: {
    color: '#69766E',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 18,
  },
});
