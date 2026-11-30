'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const V2 = require('../public/cloud-storage-v2.js');
const { makeFirestoreMock } = require('./firestore_mock.cjs');

const user = { uid: 'gv-lam-quen', isAnonymous: false };
const samplePpct = {
  'Tin học': { 10: [{ lesson_code: 'B1', lesson_name_source: 'Chủ đề minh họa', outcomes: ['YCCĐ khác môn'] }] },
  'Vật lí': { 10: [{ lesson_code: 'VL1', lesson_name_source: 'Đo lường', outcomes: ['Đổi đơn vị đo'] }] }
};
const form = { education_level: 'THPT', active_subject: 'Vật lí', active_grades: [11, 10] };

function setup(firestore) {
  const window = {
    location: { hostname: 'localhost', protocol: 'http:' },
    SUBJECT_CURRICULA: samplePpct,
    BankCore: require('../public/core.js'),
    BankStaticEngine: require('../public/static-exam-engine.js'),
    CloudStorageV2: V2,
    crypto: webcrypto
  };
  const context = vm.createContext({
    window, document: { querySelector: () => null, getElementById: () => null },
    console, crypto: webcrypto, setTimeout, clearTimeout,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }
  });
  for (const file of ['onboarding.js', 'firebase-bridge.js']) {
    vm.runInContext(fs.readFileSync(require.resolve(`../public/${file}`), 'utf8'), context);
  }
  const state = window.FirebaseState;
  state.provider = 'firebase-cloud-v2';
  state.user = user;
  state.db = firestore.db;
  state._firestoreHelpers = firestore.helpers;
  return { api: window.FirebaseClient, state, onboarding: window.BankOnboarding };
}

test('Tài khoản trống lưu thiết lập và PPCT mẫu đúng môn, đúng khối qua Firestore', async () => {
  const firestore = makeFirestoreMock({ withTransaction: true });
  const { api, state, onboarding } = setup(firestore);
  assert.equal(state.workspaceReady, false);
  await assert.rejects(api.handle('/api/profile/onboarding', form), /tải không gian/);
  await api.loadFromCloudV2(user);
  assert.equal(state.workspaceReady, true);
  assert.equal(onboarding.needsSetup(state.currentData), true);
  await assert.rejects(api.handle('/api/profile/onboarding', { ...form, active_grades: [8] }), /cấp học/);
  const saved = await api.handle('/api/profile/onboarding', form);
  assert.equal(saved.profile.onboarding_completed, true);
  assert.equal(saved.profile.education_level, 'THPT');
  assert.equal(saved.profile.active_subject, 'Vật lí');
  assert.deepEqual([...saved.profile.active_grades], [10, 11]);
  assert.deepEqual([...saved.loaded_grades], [10]);
  assert.deepEqual([...saved.missing_grades], [11]);

  const fresh = setup(firestore);
  await fresh.api.loadFromCloudV2(user);
  const data = fresh.state.currentData;
  assert.equal(data.profile.onboarding_completed, true);
  assert.equal(data.profile.education_level, 'THPT');
  assert.equal(fresh.onboarding.needsSetup(data), false);
  assert.equal(data.bank.ppct.lessons.length, 1);
  const [lesson] = data.bank.ppct.lessons;
  assert.equal(lesson.subject_name, 'Vật lí');
  assert.equal(lesson.lesson_code, 'VL1');
  assert.ok(lesson.outcome_ids[0]);
  assert.equal(data.bank.questions.length, 0);
  await assert.rejects(fresh.api.handle('/api/profile/onboarding', form), /đã có dữ liệu|đã thiết lập/);
});

test('Không ghi đè hồ sơ của giáo viên đã có PPCT riêng hoặc đã chủ động dọn khối', async () => {
  const firestore = makeFirestoreMock();
  await V2.firestoreWriteFullV2(user.uid, firestore.db, firestore.helpers, {
    profile: { active_subject: 'Vật lí' },
    bank: { ppct: { lessons: [{ grade: 10, subject_name: 'Vật lí', lesson_code: 'R1', outcomes: ['YCCĐ tự nhập'] }], cleared_grades: [11] } }
  });
  const { api, state, onboarding } = setup(firestore);
  await api.loadFromCloudV2(user);
  assert.equal(onboarding.needsSetup(state.currentData), false);
  await assert.rejects(api.handle('/api/profile/onboarding', form), /đã có dữ liệu|đã thiết lập/);
  assert.equal(state.currentData.bank.ppct.lessons[0].lesson_code, 'R1');
});

test('Có thể hoàn tất khi khối chưa có PPCT mẫu và mở lại mà vẫn ghi nhớ', async () => {
  const firestore = makeFirestoreMock();
  const { api, state } = setup(firestore);
  await api.loadFromCloudV2(user);
  await api.handle('/api/profile/onboarding', { ...form, active_grades: [11] });
  await api.loadFromCloudV2(user);
  assert.equal(state.currentData.profile.onboarding_completed, true);
  assert.equal(state.currentData.bank.ppct.lessons.length, 0);
  assert.deepEqual([...state.currentData.profile.active_grades], [11]);
});
