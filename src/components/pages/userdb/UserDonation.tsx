import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import { RootStackParamList } from '../../../navigation/types';
import { UserDonationStyles as styles } from '../../../styles/UserDonationStyles';
import { useDonation } from '../../../tanstack/hooks/useDonation';
import { useAuth } from '../../../tanstack/auth/AuthContext';
import {
  donationService,
  getLocationSuggestions,
  LocationSuggestion,
} from '../../../tanstack/services/donationServices';
import VolunteerRequestCard, {
  getRequestString,
  getVolunteerRequests,
  VolunteerRequest,
} from '../volunteer/VolunteerRequestCard';

type FoodType =
  | 'Bakery'
  | 'Produce'
  | 'Dairy'
  | 'Cooked Meals'
  | 'Beverages'
  | 'Other';
const FOOD_TYPES: { label: string; value: FoodType }[] = [
  { label: 'Bakery & Bread', value: 'Bakery' },
  { label: 'Produce', value: 'Produce' },
  { label: 'Dairy', value: 'Dairy' },
  { label: 'Prepared Food', value: 'Cooked Meals' },
  { label: 'Beverages', value: 'Beverages' },
  { label: 'Other', value: 'Other' },
];
type Navigation = NativeStackNavigationProp<RootStackParamList, 'UserDonation'>;

export default function UserDonation() {
  const navigation = useNavigation<Navigation>();
  const { role, isReady } = useAuth();
  const [foodType, setFoodType] = useState<FoodType>('Bakery');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [expiryWindow, setExpiryWindow] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [locationSuggestion, setLocationSuggestion] =
    useState<LocationSuggestion | null>(null);
  const [locationVerified, setLocationVerified] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [nearbyRequests, setNearbyRequests] = useState<VolunteerRequest[]>([]);
  const [nearbyPage, setNearbyPage] = useState(1);
  const [nearbyLoading, setNearbyLoading] = useState(true);
  const [nearbyError, setNearbyError] = useState('');
  const [showFoodTypes, setShowFoodTypes] = useState(false);
  const donationMutation = useDonation();

  useEffect(() => {
    if (isReady && role !== 'donor') {
      navigation.replace(
        role === 'volunteer'
          ? 'VolunteerDashboard'
          : role === 'admin'
          ? 'AdminDashboard'
          : 'Login',
      );
    }
  }, [isReady, navigation, role]);

  useEffect(() => {
    let isCurrent = true;
    setNearbyLoading(true);
    setNearbyError('');
    donationService
      .getNearbyRequests()
      .then(response => {
        if (isCurrent) {
          setNearbyRequests(getVolunteerRequests(response));
        }
      })
      .catch(error => {
        if (isCurrent) {
          setNearbyError(
            error instanceof Error
              ? error.message
              : 'Unable to load nearby verified donations.',
          );
        }
      })
      .finally(() => {
        if (isCurrent) {
          setNearbyLoading(false);
        }
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    const query = pickupLocation.trim();
    setLocationSuggestion(null);
    setLocationVerified(false);
    setLocationError('');

    if (query.length < 3) {
      setLocationLoading(false);
      return undefined;
    }

    setLocationLoading(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      donationService
        .suggestLocations(query, controller.signal)
        .then(response => {
          const suggestions = getLocationSuggestions(response);
          const topResult = suggestions[0];
          if (!topResult) {
            setLocationError('No real place was found for this location.');
            return;
          }
          const normalizedInput = query.toLowerCase().replace(/\s+/g, ' ');
          const normalizedLabel = topResult.label
            .toLowerCase()
            .replace(/\s+/g, ' ');
          if (normalizedInput === normalizedLabel) {
            setLocationVerified(true);
          } else {
            setLocationSuggestion(topResult);
          }
        })
        .catch(error => {
          if (controller.signal.aborted) {
            return;
          }
          setLocationError(
            error instanceof Error
              ? error.message
              : 'Unable to verify this location.',
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLocationLoading(false);
          }
        });
    }, 450);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [pickupLocation]);

  const nearbyPageCount = Math.max(
    1,
    Math.ceil(nearbyRequests.length / 3),
  );
  const nearbyItems = nearbyRequests.slice(
    (nearbyPage - 1) * 3,
    nearbyPage * 3,
  );

  useEffect(() => {
    setNearbyPage(page => Math.min(page, nearbyPageCount));
  }, [nearbyPageCount]);

  const handleClearForm = () => {
    setFoodType('Bakery');
    setItemName('');
    setQuantity('');
    setExpiryWindow('');
    setPickupLocation('');
    setPhotoUrl('');
    setDescription('');
  };

  const handlePostDonation = () => {
    const parsedQuantity = Number(quantity);
    if (
      !itemName.trim() ||
      !expiryWindow.trim() ||
      !pickupLocation.trim() ||
      !Number.isFinite(parsedQuantity) ||
      parsedQuantity <= 0
    ) {
      Alert.alert(
        'Check donation details',
        'Enter the item name, quantity, expiry window, and pickup location.',
      );
      return;
    }

    donationMutation.mutate(
      {
        foodType,
        itemName: itemName.trim(),
        quantity: parsedQuantity,
        expiryWindow: expiryWindow.trim(),
        pickupLocation: pickupLocation.trim(),
        ...(photoUrl.trim() ? { photoUrl: photoUrl.trim() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
      },
      {
        onSuccess: () => {
          handleClearForm();
          Alert.alert('Donation posted', 'Your donation was saved.', [
            {
              text: 'View dashboard',
              onPress: () => navigation.goBack(),
            },
          ]);
        },
        onError: error => {
          Alert.alert('Could not post donation', error.message);
        },
      },
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* ================= HEADER ================= */}

        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            activeOpacity={0.7}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Back to dashboard"
          >
            <MaterialDesignIcons name="arrow-left" size={20} color="#1C2C25" />
          </TouchableOpacity>

          <View style={styles.headerTitleArea}>
            <Text style={styles.headerTitle}>Share surplus food</Text>

            <View style={styles.headerBadges}>
              <View style={styles.headerBadge}>
                <MaterialDesignIcons
                  name="clock-outline"
                  size={10}
                  color="#B65C20"
                />

                <Text style={styles.headerBadgeText}>
                  LINKED TO YOUR ACCOUNT
                </Text>
              </View>

              <View style={styles.wasteTarget}>
                <MaterialDesignIcons name="leaf" size={11} color="#26734D" />

                <Text style={styles.wasteTargetText}>FOOD RESCUE NETWORK</Text>
              </View>
            </View>
          </View>

          <View style={styles.headerProfile}>
            <MaterialDesignIcons name="account" size={16} color="#FFFFFF" />
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* ================= TITLE ================= */}

          <View style={styles.titleSection}>
            <Text style={styles.pageTitle}>Give good food a next stop.</Text>

            <Text style={styles.pageDescription}>
              Add a few details so a nearby organization can make use of your
              surplus.
            </Text>

            <View style={styles.infoBanner}>
              <MaterialDesignIcons
                name="account-group-outline"
                size={13}
                color="#26734D"
              />

              <Text style={styles.infoBannerText}>
                Your donation will be linked to your signed-in account for
                tracking.
              </Text>
            </View>
          </View>

          {/* ================= DONATION FORM ================= */}

          <View style={styles.formCard}>
            <View style={styles.formHeader}>
              <View style={styles.formHeaderIcon}>
                <MaterialDesignIcons
                  name="plus-circle-outline"
                  size={17}
                  color="#26734D"
                />
              </View>

              <Text style={styles.formTitle}>Donation details</Text>

              <Text style={styles.requiredText}>* Required</Text>
            </View>

            {/* Food Type */}

            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>
                  Food Type
                  <Text style={styles.requiredStar}> *</Text>
                </Text>

                <View style={styles.autoCategorized}>
                  <MaterialDesignIcons
                    name="auto-fix"
                    size={10}
                    color="#26734D"
                  />

                  <Text style={styles.autoCategorizedText}>
                    Auto-categorized
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.foodTypeSelector}
                activeOpacity={0.8}
                onPress={() => setShowFoodTypes(!showFoodTypes)}
              >
                <View style={styles.foodTypeLeft}>
                  <MaterialDesignIcons
                    name={
                      foodType === 'Produce'
                        ? 'food-apple-outline'
                        : foodType === 'Cooked Meals'
                        ? 'silverware-fork-knife'
                        : 'bread-slice-outline'
                    }
                    size={14}
                    color="#26734D"
                  />

                  <Text style={styles.foodTypeText}>{foodType}</Text>
                </View>

                <MaterialDesignIcons
                  name={showFoodTypes ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color="#65716E"
                />
              </TouchableOpacity>

              {showFoodTypes && (
                <View style={styles.dropdown}>
                  {FOOD_TYPES.map(({ label, value }) => (
                    <TouchableOpacity
                      key={value}
                      style={styles.dropdownItem}
                      onPress={() => {
                        setFoodType(value);
                        setShowFoodTypes(false);
                      }}
                    >
                      <Text style={styles.dropdownText}>{label}</Text>

                      {foodType === value && (
                        <MaterialDesignIcons
                          name="check"
                          size={15}
                          color="#26734D"
                        />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* Item Name */}

            <View style={styles.field}>
              <Text style={styles.label}>
                Item Name
                <Text style={styles.requiredStar}> *</Text>
              </Text>

              <View style={styles.textInputContainer}>
                <TextInput
                  value={itemName}
                  onChangeText={setItemName}
                  style={styles.textInput}
                  placeholder="e.g. Fresh bread"
                  placeholderTextColor="#8A9490"
                />

                {itemName.length > 0 && (
                  <TouchableOpacity onPress={() => setItemName('')}>
                    <MaterialDesignIcons
                      name="close-circle-outline"
                      size={16}
                      color="#8A9490"
                    />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Quantity */}

            <View style={styles.field}>
              <Text style={styles.label}>
                Quantity
                <Text style={styles.requiredStar}> *</Text>
              </Text>

              <View style={styles.quantityInput}>
                <MaterialDesignIcons name="scale" size={14} color="#63706B" />

                <TextInput
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="numeric"
                  style={styles.quantityTextInput}
                  placeholder="e.g. 18"
                  placeholderTextColor="#899187"
                  accessibilityLabel="Donation quantity"
                />
              </View>

              <Text style={styles.quantityHelper}>
                Add a unit in the description if it helps.
              </Text>
            </View>

            {/* Expiry */}

            <View style={styles.field}>
              <Text style={styles.label}>
                Expiry Window
                <Text style={styles.requiredStar}> *</Text>
              </Text>

              <View style={styles.textInputContainer}>
                <MaterialDesignIcons
                  name="clock-outline"
                  size={16}
                  color="#69766E"
                />
                <TextInput
                  value={expiryWindow}
                  onChangeText={setExpiryWindow}
                  style={styles.textInput}
                  placeholder="e.g. Today by 6 PM"
                  placeholderTextColor="#899187"
                  accessibilityLabel="Expiry window"
                />
              </View>
            </View>

            {/* Pickup Location */}

            <View style={styles.field}>
              <Text style={styles.label}>
                Pickup Location
                <Text style={styles.requiredStar}> *</Text>
              </Text>

              <View style={styles.textInputContainer}>
                <MaterialDesignIcons
                  name="map-marker-outline"
                  size={17}
                  color="#26734D"
                />
                <TextInput
                  value={pickupLocation}
                  onChangeText={setPickupLocation}
                  style={styles.textInput}
                  placeholder="Street address and pickup instructions"
                  placeholderTextColor="#899187"
                  accessibilityLabel="Pickup location"
                />
              </View>
              {locationLoading ? (
                <Text style={styles.locationStatus}>
                  Checking location...
                </Text>
              ) : null}
              {locationVerified ? (
                <Text style={styles.locationVerified}>Location verified.</Text>
              ) : null}
              {locationSuggestion ? (
                <Pressable
                  onPress={() => {
                    setPickupLocation(locationSuggestion.label);
                    setLocationSuggestion(null);
                    setLocationVerified(true);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.locationSuggestion}>
                    Did you mean: {locationSuggestion.label}?
                  </Text>
                </Pressable>
              ) : null}
              {locationError ? (
                <Text style={styles.locationError}>{locationError}</Text>
              ) : null}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                style={styles.multilineInput}
                placeholder="Add helpful details about the food"
                placeholderTextColor="#899187"
                multiline
                textAlignVertical="top"
                accessibilityLabel="Donation description"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Photo URL (optional)</Text>
              <View style={styles.textInputContainer}>
                <MaterialDesignIcons
                  name="image-outline"
                  size={17}
                  color="#26734D"
                />
                <TextInput
                  value={photoUrl}
                  onChangeText={setPhotoUrl}
                  style={styles.textInput}
                  placeholder="https://..."
                  placeholderTextColor="#899187"
                  autoCapitalize="none"
                  keyboardType="url"
                  accessibilityLabel="Photo URL"
                />
              </View>
            </View>

            {/* Submit */}

            <TouchableOpacity
              style={styles.postDonationButton}
              activeOpacity={0.85}
              disabled={donationMutation.isPending}
              onPress={handlePostDonation}
            >
              <Text style={styles.postDonationText}>
                {donationMutation.isPending ? 'Posting...' : 'Post Donation'}
              </Text>

              <MaterialDesignIcons
                name="arrow-right"
                size={17}
                color="#FFFFFF"
              />
            </TouchableOpacity>

            {/* Clear */}

            <TouchableOpacity
              style={styles.clearButton}
              activeOpacity={0.8}
              onPress={handleClearForm}
            >
              <Text style={styles.clearButtonText}>Clear Form</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.nearbySection}>
            <Text style={styles.nearbyTitle}>Nearby verified donations</Text>
            <Text style={styles.nearbySubtitle}>
              Browse the latest verified pickups in your area.
            </Text>
            {nearbyLoading ? (
              <Text style={styles.nearbyStatus}>Loading nearby donations...</Text>
            ) : nearbyError ? (
              <Text style={styles.nearbyError}>{nearbyError}</Text>
            ) : nearbyItems.length > 0 ? (
              nearbyItems.map((request, index) => (
                <VolunteerRequestCard
                  key={
                    getRequestString(request, [
                      '_id',
                      'id',
                      'donationId',
                      'requestId',
                    ]) ?? `nearby-${index}`
                  }
                  request={request}
                  index={index}
                />
              ))
            ) : (
              <Text style={styles.nearbyStatus}>
                No verified nearby donations are available.
              </Text>
            )}
            {nearbyPageCount > 1 ? (
              <View style={styles.nearbyPagination}>
                <Pressable
                  style={[
                    styles.nearbyPageButton,
                    nearbyPage === 1 && styles.nearbyPageButtonDisabled,
                  ]}
                  disabled={nearbyPage === 1}
                  onPress={() =>
                    setNearbyPage(page => Math.max(1, page - 1))
                  }
                >
                  <Text style={styles.nearbyPageButtonText}>Previous</Text>
                </Pressable>
                <Text style={styles.nearbyPageLabel}>
                  Page {nearbyPage} of {nearbyPageCount}
                </Text>
                <Pressable
                  style={[
                    styles.nearbyPageButton,
                    nearbyPage === nearbyPageCount &&
                      styles.nearbyPageButtonDisabled,
                  ]}
                  disabled={nearbyPage === nearbyPageCount}
                  onPress={() =>
                    setNearbyPage(page =>
                      Math.min(nearbyPageCount, page + 1),
                    )
                  }
                >
                  <Text style={styles.nearbyPageButtonText}>Next</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.trackingNote}>
            <MaterialDesignIcons name="heart-pulse" size={21} color="#26734D" />
            <View style={styles.trackingNoteCopy}>
              <Text style={styles.trackingNoteTitle}>
                Your food stays connected to you.
              </Text>
              <Text style={styles.trackingNoteDescription}>
                After posting, follow your donation and its status from your
                dashboard.
              </Text>
            </View>
          </View>

          <View style={styles.bottomSpacing} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
