# Firestore 에뮬레이터로 보안 v2 시험하기

Java 21이면 firebase-tools 14를 씁니다 (15는 Java 25 이상 필요).

```
mkdir emu && cd emu && npm init -y && npm i firebase-tools@14
echo '{"firestore":{"rules":"test.rules"},"emulators":{"firestore":{"port":8080,"host":"127.0.0.1"},"ui":{"enabled":false},"singleProjectMode":true}}' > firebase.json
# 시험용 관리자 비밀번호 'admin-test-pw'의 해시로 자리표시자를 채운다
sed "s/ADMIN_HASH_PLACEHOLDER/182a047284cf242e9e1c9e99d0ad89554d54b9c534d5e9c4f437895a0cb19aee/" ../firestore.rules > test.rules
npx firebase emulators:start --only firestore --project demo-thenew
# 다른 창에서
FIRESTORE_EMULATOR=127.0.0.1:8080 EMU_PROJECT=demo-thenew node --test tests/emulator/security-v2.emu.mjs
```
