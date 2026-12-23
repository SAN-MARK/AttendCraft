import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import fs from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, collection, getDocs, serverTimestamp } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

export async function runSecurityRulesSuite() {
  testEnv = await initializeTestEnvironment({
    projectId: 'light-flow-15jvd',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  const alice = testEnv.authenticatedContext('alice_uid', { email: 'alice@example.com', email_verified: true });
  const bob = testEnv.authenticatedContext('bob_uid', { email: 'bob@example.com', email_verified: true });
  const unverified = testEnv.authenticatedContext('unv_uid', { email: 'u@example.com', email_verified: false });

  // 1. Cross-user read denied
  await assertFails(getDoc(doc(bob.firestore(), 'users/alice_uid')));

  // 2. Unverified email write denied
  await assertFails(
    setDoc(doc(unverified.firestore(), 'users/unv_uid'), {
      uid: 'unv_uid',
      ownerId: 'unv_uid',
      displayName: 'Unverified',
      email: 'u@example.com',
      photoURL: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // Valid user doc creation
  await assertSucceeds(
    setDoc(doc(alice.firestore(), 'users/alice_uid'), {
      uid: 'alice_uid',
      ownerId: 'alice_uid',
      displayName: 'Alice',
      email: 'alice@example.com',
      photoURL: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 3. Shadow field injection denied
  await assertFails(
    setDoc(doc(alice.firestore(), 'users/alice_uid/subjects/sub1'), {
      ownerId: 'alice_uid',
      id: 'sub1',
      semester_id: 'sem4',
      name: 'Data Structures',
      code: '220C4A',
      weekly_hours: 5,
      color: '#00E5FF',
      total_planned_hours: 75,
      faculty: 'Prof S',
      room: '204',
      isAdmin: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 4. Owner spoofing denied
  await assertFails(
    setDoc(doc(alice.firestore(), 'users/alice_uid/subjects/sub2'), {
      ownerId: 'bob_uid',
      id: 'sub2',
      semester_id: 'sem4',
      name: 'Stats',
      code: '220S4B',
      weekly_hours: 5,
      color: '#10B981',
      total_planned_hours: 75,
      faculty: 'Prof K',
      room: '202',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 5. ID poisoning denied
  await assertFails(
    setDoc(doc(alice.firestore(), 'users/alice_uid/subjects/bad..id$'), {
      ownerId: 'alice_uid',
      id: 'bad..id$',
      semester_id: 'sem4',
      name: 'Stats',
      code: '220S4B',
      weekly_hours: 5,
      color: '#10B981',
      total_planned_hours: 75,
      faculty: 'Prof K',
      room: '202',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 6. Forged client timestamp denied
  await assertFails(
    setDoc(doc(alice.firestore(), 'users/alice_uid/subjects/sub3'), {
      ownerId: 'alice_uid',
      id: 'sub3',
      semester_id: 'sem4',
      name: 'Tamil',
      code: '120L4T',
      weekly_hours: 5,
      color: '#F59E0B',
      total_planned_hours: 75,
      faculty: 'Prof V',
      room: '108',
      createdAt: new Date('2020-01-01T00:00:00Z'),
      updatedAt: serverTimestamp(),
    }),
  );

  // 7 & 8. Terminal state lock on OD requests
  await assertSucceeds(
    setDoc(doc(alice.firestore(), 'users/alice_uid/odRequests/od1'), {
      ownerId: 'alice_uid',
      id: 'od1',
      user_id: 'alice_uid',
      subject_id: 'sub1',
      subject_name: 'Data Structures',
      start_date: '2026-12-18',
      end_date: '2026-12-18',
      reason: 'Symposium',
      letter_text: 'Formal OD letter body',
      status: 'approved',
      created_at: '2026-12-18T09:00:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
  await assertFails(
    updateDoc(doc(alice.firestore(), 'users/alice_uid/odRequests/od1'), {
      status: 'pending',
      updatedAt: serverTimestamp(),
    }),
  );

  // 9. Blanket list scraping denied
  await assertFails(getDocs(collection(alice.firestore(), 'users')));
  await assertFails(getDocs(collection(alice.firestore(), 'sharedTimetables')));

  // 10 & 11. Shared timetable PII leak & hijack denied
  await assertFails(
    setDoc(doc(alice.firestore(), 'sharedTimetables/tt_bad'), {
      ownerId: 'alice_uid',
      shareId: 'tt_bad',
      title: 'BCA Sem 4',
      university: 'University of Madras',
      degree: 'BCA',
      semesterName: 'Sem 4',
      dailyHours: 5,
      email: 'alice@example.com',
      subjects: [],
      slots: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 12. Oversized payload denied
  await assertFails(
    setDoc(doc(alice.firestore(), 'users/alice_uid/chatMessages/msg1'), {
      ownerId: 'alice_uid',
      id: 'msg1',
      role: 'user',
      text: 'x'.repeat(4005),
      timestamp: 'Now',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  await testEnv.cleanup();
}
