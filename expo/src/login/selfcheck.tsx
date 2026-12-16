import { File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, Text } from 'react-native';

import { selfTest, type Checked, type Vectors } from '../notify/selftest';
import vectors from '../notify/vectors.json';
import { C } from '../theme';

export function SelfCheck() {
  const [results, setResults] = useState<Checked[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    selfTest(vectors as Vectors, true).then(
      (done) => {
        setResults(done);
        if (Platform.OS === 'web') return;
        try {
          const file = new File(Paths.document, 'mail-self-test.json');
          if (!file.exists) file.create({ intermediates: true });
          file.write(JSON.stringify({ platform: Platform.OS, passed: done.filter((one) => one.ok).length, failed: done.filter((one) => !one.ok).length, results: done }));
        } catch (error) {
          setProblem(String(error));
        }
      },
      (error) => setProblem(String(error)),
    );
  }, []);
  const failed = results?.filter((one) => !one.ok).length ?? 0;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.navy }} contentContainerStyle={{ padding: 24, paddingTop: 80, gap: 8 }}>
      <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700' }}>
        Message cryptography self-test
      </Text>
      <Text style={{ color: C.soft, fontSize: 15 }}>{results ? `${results.length - failed} passed, ${failed} failed, on ${Platform.OS}` : (problem ?? 'Running')}</Text>
      {results?.map((one) => (
        <Text key={one.name} style={{ color: one.ok ? '#FFFFFF' : '#FFB4B4', fontSize: 15 }}>
          {one.ok ? 'Pass' : 'FAIL'}: {one.name}
        </Text>
      ))}
      {results && problem ? <Text style={{ color: '#FFB4B4', fontSize: 15 }}>{problem}</Text> : null}
    </ScrollView>
  );
}
