import React from 'react';
import { Pressable, Text, View } from 'react-native';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';

export type VolunteerRequest = Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function getVolunteerRequests(value: unknown): VolunteerRequest[] {
  if (Array.isArray(value)) {
    return value.filter(
      (item): item is VolunteerRequest =>
        typeof item === 'object' && item !== null && !Array.isArray(item),
    );
  }
  if (typeof value !== 'object' || value === null) {
    return [];
  }

  const record = value as VolunteerRequest;
  for (const key of [
    'nearby',
    'requests',
    'tasks',
    'donations',
    'items',
    'results',
    'data',
  ]) {
    const nested = record[key];
    if (Array.isArray(nested)) {
      return nested.filter(
        (item): item is VolunteerRequest =>
          typeof item === 'object' && item !== null && !Array.isArray(item),
      );
    }
    if (typeof nested === 'object' && nested !== null) {
      const requests = getVolunteerRequests(nested);
      if (requests.length) {
        return requests;
      }
    }
  }

  return ['itemName', 'foodType', 'pickupLocation'].some(field =>
    Object.keys(record).some(key => key.toLowerCase() === field.toLowerCase()),
  )
    ? [record]
    : [];
}

export function getRequestString(
  request: VolunteerRequest,
  fields: string[],
): string | undefined {
  for (const field of fields) {
    const value = Object.entries(request).find(
      ([key]) => key.toLowerCase() === field.toLowerCase(),
    )?.[1];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
    if (isRecord(value)) {
      const nestedValue = Object.entries(value).find(
        ([key]) =>
          ['name', 'address', 'email'].includes(key.toLowerCase()) &&
          typeof value[key] === 'string',
      )?.[1];
      if (typeof nestedValue === 'string' && nestedValue.trim()) {
        return nestedValue.trim();
      }
    }
  }
  return undefined;
}

function formatSchedule(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? value : new Date(timestamp).toLocaleString();
}

export default function VolunteerRequestCard({
  request,
  index,
  onAccept,
  isAccepting = false,
  onComplete,
  onSelect,
  isSelected = false,
}: {
  request: VolunteerRequest;
  index: number;
  onAccept?: () => void;
  isAccepting?: boolean;
  onComplete?: () => void;
  onSelect?: () => void;
  isSelected?: boolean;
}) {
  const title =
    getRequestString(request, ['itemName', 'foodType', 'title', 'foodName']) ??
    'Food pickup';
  const location =
    getRequestString(request, [
      'pickupLocation',
      'pickupAddress',
      'location',
    ]) ?? 'Pickup location not provided';
  const schedule = formatSchedule(
    getRequestString(request, [
      'pickupTime',
      'pickupDate',
      'scheduledAt',
      'pickupSchedule',
    ]),
  );
  const quantity = getRequestString(request, ['quantity', 'amount']);
  const unit = getRequestString(request, ['unit']);
  const status =
    getRequestString(request, ['status', 'donationStatus', 'requestStatus']) ??
    'Status unavailable';
  const isAccepted = [
    'accepted',
    'pending pickup',
    'in progress',
    'in-progress',
  ].includes(status.toLowerCase());
  const isComplete = ['completed', 'complete', 'delivered'].includes(
    status.toLowerCase(),
  );
  const canAccept =
    status.toLowerCase() === 'verified' && Boolean(onAccept);
  const statusColor = isAccepted || isComplete ? '#26734D' : '#8C6819';
  const statusBackground = isAccepted || isComplete ? '#E2EDDF' : '#F6E7B8';
  const description = getRequestString(request, ['description', 'notes']);

  const canComplete = isAccepted && !isComplete && Boolean(onComplete);

  return (
    <Pressable
      style={[styles.requestCard, isSelected && styles.selectedRequestCard]}
      onPress={onSelect}
      accessibilityRole={onSelect ? 'button' : undefined}
    >
      <View style={styles.requestHeader}>
        <View style={styles.requestIcon}>
          <MaterialDesignIcons
            name="food-apple-outline"
            size={20}
            color="#26734D"
          />
        </View>
        <View style={styles.requestHeading}>
          <Text style={styles.requestTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.requestSubheading}>
            {quantity ? `${quantity}${unit ? ` ${unit}` : ''} · ` : ''}
            {getRequestString(request, ['donorName', 'organizationName']) ??
              `Pickup request ${index + 1}`}
          </Text>
        </View>
        <View
          style={[styles.statusBadge, { backgroundColor: statusBackground }]}
        >
          <Text style={[styles.statusText, { color: statusColor }]}>
            {status}
          </Text>
        </View>
      </View>

      {description ? (
        <Text style={styles.requestDescription}>{description}</Text>
      ) : null}

      <View style={styles.requestDetails}>
        <View style={styles.detailRow}>
          <MaterialDesignIcons
            name="map-marker-outline"
            size={16}
            color="#00805A"
          />
          <Text style={styles.detailText} numberOfLines={2}>
            {location}
          </Text>
        </View>
        {schedule ? (
          <View style={styles.detailRow}>
            <MaterialDesignIcons
              name="clock-outline"
              size={16}
              color="#00805A"
            />
            <Text style={styles.detailText}>{schedule}</Text>
          </View>
        ) : null}
      </View>

      {onAccept && !canComplete ? (
        <Pressable
          style={[
            styles.acceptButton,
            (!canAccept || isAccepted || isComplete || isAccepting) &&
              styles.acceptButtonDisabled,
          ]}
          disabled={!canAccept || isAccepted || isComplete || isAccepting}
          onPress={onAccept}
          accessibilityRole="button"
          accessibilityLabel={`Accept ${title}`}
        >
          {isAccepting ? (
            <Text style={styles.acceptButtonText}>Accepting...</Text>
          ) : (
            <Text style={styles.acceptButtonText}>
              {isAccepted || isComplete
                ? 'Request Accepted'
                : canAccept
                ? 'Accept Request'
                : 'Status unavailable'}
            </Text>
          )}
        </Pressable>
      ) : null}
      {canComplete ? (
        <Pressable
          style={[
            styles.acceptButton,
            isAccepting && styles.acceptButtonDisabled,
          ]}
          disabled={isAccepting}
          onPress={onComplete}
          accessibilityRole="button"
        >
          <Text style={styles.acceptButtonText}>
            {isAccepting ? 'Confirming...' : 'Confirm Delivery'}
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = {
  requestCard: {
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
  selectedRequestCard: {
    borderColor: '#26734D',
    borderWidth: 2,
  },
  requestHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  },
  requestIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#E0F5EC',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginRight: 10,
  },
  requestHeading: {
    flex: 1,
  },
  requestTitle: {
    color: '#293430',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800' as const,
  },
  requestSubheading: {
    color: '#727C79',
    fontSize: 10,
    marginTop: 3,
  },
  statusBadge: {
    maxWidth: 105,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    marginLeft: 7,
  },
  statusText: {
    fontSize: 9,
    fontWeight: '700' as const,
  },
  requestDescription: {
    color: '#68736F',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
  },
  requestDetails: {
    marginTop: 11,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: '#F0F2F1',
    gap: 7,
  },
  detailRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
  },
  detailText: {
    flex: 1,
    color: '#68736F',
    fontSize: 10,
    lineHeight: 15,
  },
  acceptButton: {
    height: 40,
    borderRadius: 10,
    backgroundColor: '#00A878',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginTop: 12,
  },
  acceptButtonDisabled: {
    backgroundColor: '#E2E5E8',
  },
  acceptButtonText: {
    color: '#12312A',
    fontSize: 12,
    fontWeight: '800' as const,
  },
};
