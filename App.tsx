import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  NativeEventEmitter,
  NativeModules,
  Platform,
  StyleSheet,
  Alert,
  PermissionsAndroid,
  Dimensions,
  ScrollView,
} from 'react-native';
import Pedometer from 'react-native-pedometer-ios-android';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { LineChart } from 'react-native-chart-kit';

// Request runtime permission for activity recognition on Android (API 29+)
async function requestActivityPermission() {
  if (Platform.OS === 'android' && Platform.Version >= 29) {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACTIVITY_RECOGNITION,
      {
        title: 'Activity Recognition Permission',
        message: 'This app needs access to your activity to count steps.',
        buttonNeutral: 'Ask Me Later',
        buttonNegative: 'Cancel',
        buttonPositive: 'OK',
      }
    );
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      Alert.alert(
        'Permission Denied',
        "Step counting won't work without this permission."
      );
      return false;
    }
  }
  return true;
}

// Helper: format date 'YYYY-MM-DD'
function formatDate(date: Date) {
  return date.toISOString().split('T')[0];
}

const STORAGE_KEY = 'STEP_COUNTS_BY_DATE';

const App: React.FC = () => {
  const [stepCount, setStepCount] = useState<number>(0);
  const [dailySteps, setDailySteps] = useState<Record<string, number>>({});

  // Save daily steps in AsyncStorage to persist across launches
  const saveDailySteps = async (date: string, steps: number) => {
    try {
      const existingJson = await AsyncStorage.getItem(STORAGE_KEY);
      let existingData: Record<string, number> = existingJson
        ? JSON.parse(existingJson)
        : {};

      existingData[date] = steps;
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(existingData));
      setDailySteps(existingData);
    } catch (e) {
      console.log('Failed to save daily steps', e);
    }
  };

  // Load daily steps from AsyncStorage
  const loadDailySteps = async () => {
    try {
      const json = await AsyncStorage.getItem(STORAGE_KEY);
      if (json) {
        setDailySteps(JSON.parse(json));
      }
    } catch (e) {
      console.log('Failed to load daily steps', e);
    }
  };

  useEffect(() => {
    loadDailySteps();
  }, []);

  useEffect(() => {
    const startStepCounter = async () => {
      const hasPermission = await requestActivityPermission();
      if (!hasPermission) return;

      try {
        const supported = await Pedometer.isSupported();
        if (!supported) {
          Alert.alert(
            'Step Counter Not Supported',
            'Your device does not support step counting.'
          );
          return;
        }

        const eventEmitter = new NativeEventEmitter(NativeModules.Pedometer);
        const subscription = eventEmitter.addListener(
          'StepCounter',
          (data: { steps: number }) => {
            setStepCount(data.steps);

            // Save/update daily steps
            const today = formatDate(new Date());
            saveDailySteps(today, data.steps);
          }
        );

        Pedometer.startStepCounter();

        return () => {
          subscription.remove();
          if (Pedometer.stopStepCounter) {
            Pedometer.stopStepCounter();
          }
        };
      } catch (error) {
        Alert.alert('Error', 'Failed to start pedometer: ' + error);
      }
    };

    startStepCounter();
  }, []);

  const calories = stepCount * 0.04;

  // Prepare chart data for last 7 days
  const getLast7Days = () => {
    const result = [];
    const labels = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      const key = formatDate(d);
      labels.push(label);
      result.push(dailySteps[key] || 0);
    }
    return { labels, data: result };
  };

  const { labels, data } = getLast7Days();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Step Counter</Text>
      <Text style={styles.steps}>{stepCount} steps</Text>
      <Text style={styles.calories}>Calories burned: {calories.toFixed(2)}</Text>

      <Text style={[styles.title, { marginTop: 30 }]}>Last 7 Days Activity</Text>

      <LineChart
        data={{
          labels,
          datasets: [
            {
              data,
            },
          ],
        }}
        width={Dimensions.get('window').width - 40} // some padding
        height={220}
        yAxisLabel=""
        yAxisSuffix=" steps"
        chartConfig={{
          backgroundColor: '#fff',
          backgroundGradientFrom: '#aaf0d1',
          backgroundGradientTo: '#44c997',
          decimalPlaces: 0,
          color: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
          labelColor: (opacity = 1) => `rgba(0, 0, 0, ${opacity})`,
          style: { borderRadius: 16 },
          propsForDots: { r: '6', strokeWidth: '2', stroke: '#1f7a61' },
        }}
        style={{ marginVertical: 10, borderRadius: 16 }}
      />

      <View style={styles.dailySummary}>
        {labels.map((day, index) => (
          <View style={styles.dailyItem} key={index}>
            <Text style={styles.dailyDay}>{day}</Text>
            <Text style={styles.dailySteps}>{data[index]} steps</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
    backgroundColor: '#e7f5e6',
  },
  title: { fontSize: 28, fontWeight: 'bold', marginBottom: 10, color: '#084c26' },
  steps: { fontSize: 36, marginBottom: 5, color: '#2a7a2a' },
  calories: { fontSize: 22, color: '#356b35' },
  dailySummary: {
    marginTop: 10,
    width: '100%',
    borderTopWidth: 1,
    borderColor: '#aacfc1',
    paddingTop: 10,
  },
  dailyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  dailyDay: { fontSize: 16, color: '#084c26' },
  dailySteps: { fontSize: 16, color: '#084c26', fontWeight: 'bold' },
});

export default App;

