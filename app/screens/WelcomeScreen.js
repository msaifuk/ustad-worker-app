import React, { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { t } from '../utils/i18n';

const BRAND = '#4f46e5';
const SLIDES = [
  { icon: 'map-marker-radius', bg: '#e0f2fe', color: '#0369a1', title: 'Apne ilaqe mein kaam payein', text: 'Qareeb ke customers ki jobs seedha aapke phone par aati hain.' },
  { icon: 'cash-multiple', bg: '#dcfce7', color: '#15803d', title: 'Fixed price, cash payment', text: 'Price pehle se pata. Kaam ke baad customer aapko cash deta hai.' },
  { icon: 'star-circle', bg: '#fef3c7', color: '#b45309', title: 'Rating barhayein, zyada kaam', text: 'Achhe kaam se rating aur level barhta hai — aur zyada jobs milti hain.' },
];

// First screen of the worker app for someone not logged in.
export default function WelcomeScreen({ navigation }) {
  const { width, height } = useWindowDimensions();
  const art = height < 760 ? 160 : 220;
  const [i, setI] = useState(0);
  const ref = useRef(null);
  const go = (n) => { setI(n); ref.current?.scrollTo({ x: n * width, animated: true }); };
  const last = i === SLIDES.length - 1;
  return (
    <View style={styles.container}>
      <View style={styles.top}>
        <Text style={styles.brand}>{t('Ustad Partner')}</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Login')}><Text style={styles.skip}>{t('Login')}</Text></TouchableOpacity>
      </View>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}
      >
        {SLIDES.map((s) => (
          <View key={s.title} style={[styles.slide, { width }]}>
            <View style={[styles.art, { width: art, height: art, borderRadius: art / 2, backgroundColor: s.bg }]}>
              <Icon name={s.icon} size={art / 2} color={s.color} />
            </View>
            <Text style={styles.title}>{t(s.title)}</Text>
            <Text style={styles.text}>{t(s.text)}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {SLIDES.map((s, n) => <View key={s.title} style={[styles.dot, n === i && styles.dotOn]} />)}
      </View>
      <View style={styles.bottom}>
        {last ? (
          <TouchableOpacity style={styles.primary} onPress={() => navigation.navigate('Register')}>
            <Text style={styles.primaryText}>{t('Shuru karein — account banayein')}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.primary} onPress={() => go(i + 1)}>
            <Text style={styles.primaryText}>{t('Aage')}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.secondary} onPress={() => navigation.navigate('Login')}>
          <Text style={styles.secondaryText}>{t('Pehle se account hai? Login karein')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: 48 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  brand: { fontSize: 18, fontWeight: 'bold', color: BRAND },
  skip: { fontSize: 15, color: '#6b7085', fontWeight: '600' },
  slide: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  art: { alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1a1a2e', textAlign: 'center' },
  text: { fontSize: 15.5, color: '#5b6075', textAlign: 'center', marginTop: 12, lineHeight: 23 },
  dots: { flexDirection: 'row', justifyContent: 'center', marginVertical: 16 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#d4d7e3', marginHorizontal: 4 },
  dotOn: { width: 22, backgroundColor: BRAND },
  bottom: { paddingHorizontal: 20, paddingBottom: 28 },
  primary: { backgroundColor: BRAND, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  secondary: { paddingVertical: 14, alignItems: 'center' },
  secondaryText: { color: BRAND, fontSize: 15, fontWeight: '600' },
});
