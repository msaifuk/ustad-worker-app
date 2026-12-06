import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import api from './api';

// Where the phone is right now, or null (no permission / GPS off / too slow).
// askIfNeeded: show the Android permission dialog if we do not have it yet.
export async function currentLocation(askIfNeeded = true) {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted' && askIfNeeded) {
      ({ status } = await Location.requestForegroundPermissionsAsync());
    }
    if (status !== 'granted') return null;
    // A recent cached fix is fine and instant; otherwise ask the GPS (max ~10 s).
    const last = await Location.getLastKnownPositionAsync({ maxAge: 120000 }).catch(() => null);
    const pos = last || await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise((resolve) => setTimeout(() => resolve(null), 10000)),
    ]);
    if (!pos) return null;
    return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
  } catch (_) {
    return null;
  }
}

export async function hasLocationPermission() {
  try {
    return (await Location.getForegroundPermissionsAsync()).status === 'granted';
  } catch (_) {
    return false;
  }
}

// Fresh GPS fix (not the cached one), for live tracking on the way to a customer.
async function freshLocation() {
  try {
    if (!(await hasLocationPermission())) return null;
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise((resolve) => setTimeout(() => resolve(null), 15000)),
    ]);
    return pos ? { latitude: pos.coords.latitude, longitude: pos.coords.longitude } : null;
  } catch (_) {
    return null;
  }
}

// While the worker is online and the app is open, keep the server told where they are:
// every 30 s when travelling to a customer (live map), otherwise every 3 minutes.
export function useShareLocation(isOnline, travelling) {
  const timer = useRef(null);
  useEffect(() => {
    clearInterval(timer.current);
    if (!isOnline) return undefined;
    const send = async () => {
      if (AppState.currentState !== 'active') return;
      const loc = travelling ? await freshLocation() : await currentLocation(false);
      if (loc) api.put('/workers/location', loc).catch(() => {});
    };
    send();
    timer.current = setInterval(send, travelling ? 30000 : 180000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') send(); });
    return () => { clearInterval(timer.current); sub.remove(); };
  }, [isOnline, travelling]);
}
