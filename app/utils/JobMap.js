import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { nativeMapsOn, mapsModule } from './nativeMaps';
import { mapConfig } from './mapConfig';

// Small map on the job screen: the customer's pin and the worker's own blue dot, so he
// sees where the house is before pressing Directions. Shown only when the phone's map is
// available (see nativeMaps.js); otherwise nothing is drawn and Directions still works.
export default function JobMap({ latitude, longitude, height = 190 }) {
  const [cfg, setCfg] = useState(null);
  useEffect(() => { let alive = true; mapConfig().then((c) => { if (alive) setCfg(c); }); return () => { alive = false; }; }, []);

  const lat = Number(latitude);
  const lng = Number(longitude);
  if (latitude == null || longitude == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (!cfg || !nativeMapsOn(cfg)) return null;
  return <Preview lat={lat} lng={lng} height={height} />;
}

function Preview({ lat, lng, height }) {
  const { default: MapView, Marker, PROVIDER_GOOGLE } = mapsModule();
  const ref = useRef(null);
  const fitted = useRef(false);
  const home = { latitude: lat, longitude: lng };

  // Once the phone knows where the worker is, zoom out to show both him and the house.
  const onUser = (e) => {
    const c = e && e.nativeEvent && e.nativeEvent.coordinate;
    if (fitted.current || !c || !ref.current) return;
    fitted.current = true;
    ref.current.fitToCoordinates([home, { latitude: c.latitude, longitude: c.longitude }], {
      edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: true,
    });
  };

  return (
    <View style={[styles.box, { height }]}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={{ ...home, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
        showsUserLocation
        showsMyLocationButton={false}
        onUserLocationChange={onUser}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
      >
        <Marker coordinate={home} tracksViewChanges={false} anchor={{ x: 0.5, y: 0.9 }}>
          <Text style={styles.pin}>🏠</Text>
        </Marker>
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#eef0f3', marginTop: 10 },
  pin: { fontSize: 28, lineHeight: 32 },
});
