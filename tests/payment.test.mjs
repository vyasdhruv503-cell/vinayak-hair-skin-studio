import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {services, advanceAmount, advanceLabel} from '../services.mjs';
import {qrMatrix} from '../qr.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Advance booking amounts charge standard prices under ₹200 and ₹200 for expensive services', () => {
  const byId = id => services.find(s => s.id === id);
  assert.equal(advanceAmount(byId('wash-mask')), 70);
  assert.equal(advanceAmount(byId('haircut')), 100);
  assert.equal(advanceAmount(byId('special-cut')), 150);
  assert.equal(advanceAmount(byId('hair-colour')), 150);
  assert.equal(advanceAmount(byId('hair-spa')), 200);
  assert.equal(advanceAmount(byId('keratin')), 200);
  assert.equal(advanceAmount(byId('hydra')), 200);
  assert.equal(advanceLabel(byId('hair-spa')), '₹200 advance');
});

test('Pure-JS QR generator builds valid square matrices with finder patterns for UPI URLs', () => {
  const upi = 'upi://pay?pa=vinayakhair@okicici&pn=VINAYAK%20Hair%20%26%20Skin%20Studio&am=200&cu=INR&tn=Vinayak%20Hair%20spa';
  const m = qrMatrix(upi);
  assert.ok(m.length >= 21 && m.length === m[0].length);
  // Top-left 7x7 finder corners must be dark
  assert.equal(m[0][0], 1);
  assert.equal(m[0][6], 1);
  assert.equal(m[6][0], 1);
  assert.equal(m[3][3], 1);
  // Top-right and bottom-left finder centers must be dark
  assert.equal(m[3][m.length - 4], 1);
  assert.equal(m[m.length - 4][3], 1);

  // Version 7 (107-122 bytes -> 45x45) and Version 8 (123-152 bytes -> 49x49) must draw timing-row alignment patterns
  const v7Upi = 'upi://pay?pa=9714100910@fam&pn=VINAYAK%20Hair%20and%20Skin%20Studio&am=150&cu=INR&tn=Vinayak%20Special%20haircut';
  const m7 = qrMatrix(v7Upi);
  assert.equal(m7.length, 45);
  assert.equal(m7[6][22], 1);
  assert.equal(m7[5][22], 0);
  assert.equal(m7[4][22], 1);
  assert.equal(m7[22][6], 1);
  assert.equal(m7[22][5], 0);
  assert.equal(m7[22][4], 1);

  const v8Upi = 'upi://pay?pa=9714100910@fam&pn=VINAYAK%20Hair%20and%20Skin%20Studio&am=200&cu=INR&tn=Vinayak%20Nanoplastia%20hair%20treatment';
  const m8 = qrMatrix(v8Upi);
  assert.equal(m8.length, 49);
  assert.equal(m8[6][24], 1);
  assert.equal(m8[5][24], 0);
  assert.equal(m8[4][24], 1);
});

test('UPI advance payment configuration, UTR validation, duplicate prevention and owner verification', {timeout: 30000}, async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vinayak-pay-'));
  let child;
  try {
    const probe = net.createServer();
    await new Promise(r => probe.listen(0, '127.0.0.1', r));
    const port = probe.address().port;
    await new Promise(r => probe.close(r));
    const base = `http://127.0.0.1:${port}`, origin = 'https://pay.example.test', ownerPass = 'owner-pay-' + randomUUID(), custPass = 'cust-pay-' + randomUUID();

    child = spawn(process.execPath, ['server.mjs'], {
      cwd: root,
      env: {...process.env, NODE_ENV: 'production', PORT: String(port), HOST: '127.0.0.1', APP_ORIGIN: origin, SALON_DATA_DIR: temp, SALON_OWNER_PASSWORD: ownerPass, SALON_OWNER_PASSWORD_FILE: ''},
      stdio: ['ignore', 'pipe', 'pipe']
    });
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(Error('Startup timeout')), 10000);
      child.stdout.once('data', () => { clearTimeout(t); resolve(); });
      child.once('exit', code => { clearTimeout(t); reject(Error('Startup failed: ' + code)); });
    });

    const api = (url, method = 'GET', body, cookie = '') => fetch(base + url, {
      method,
      headers: {Origin: origin, ...(body ? {'Content-Type': 'application/json'} : {}), ...(cookie ? {Cookie: cookie} : {})},
      body: body ? JSON.stringify(body) : undefined
    });
    const token = r => r.headers.get('set-cookie').split(';')[0];

    const initialCfg = await (await api('/api/payment-config')).json();
    assert.equal(initialCfg.enabled, false);

    const ownerCookie = token(await api('/api/login', 'POST', {password: ownerPass}));
    assert.equal((await api('/api/owner/payment', 'POST', {enabled: true, upiId: 'bad-upi', payeeName: 'Vinayak'}, ownerCookie)).status, 400);

    const saved = await api('/api/owner/payment', 'POST', {enabled: true, upiId: 'vinayak@okicici', payeeName: 'VINAYAK Studio'}, ownerCookie);
    assert.equal(saved.status, 200);
    const liveCfg = await (await api('/api/payment-config')).json();
    assert.deepEqual(liveCfg, {enabled: true, upiId: 'vinayak@okicici', payeeName: 'VINAYAK Studio'});

    const custCookie = token(await api('/api/customer/register', 'POST', {username: 'pay-user', name: 'Pay User', phone: '9876543210', password: custPass}));
    const slot1 = await (await api('/api/owner/slots', 'POST', {service: 'haircut', date: '2030-05-01', start: '10:00', end: '10:30'}, ownerCookie)).json();
    const slot2 = await (await api('/api/owner/slots', 'POST', {service: 'hair-spa', date: '2030-05-01', start: '11:00', end: '12:00'}, ownerCookie)).json();
    const slot3 = await (await api('/api/owner/slots', 'POST', {service: 'special-cut', date: '2030-05-01', start: '12:30', end: '13:00'}, ownerCookie)).json();

    // Invalid short UTR rejected with 400
    assert.equal((await api('/api/bookings', 'POST', {slot: slot1.id, name: 'Pay User', phone: '9876543210', notes: '', utr: 'bad'}, custCookie)).status, 400);

    // Blank UTR (QR scan payment without entering UTR) succeeds and stays pending_payment
    const bQrRes = await api('/api/bookings', 'POST', {slot: slot3.id, name: 'Pay User', phone: '9876543210', notes: ''}, custCookie);
    assert.equal(bQrRes.status, 201);
    const bQr = await bQrRes.json();
    assert.equal(bQr.status, 'pending_payment');
    assert.deepEqual(bQr.payment, {amount: 150, utr: '', status: 'pending_verification'});

    // Valid UTR accepted for ₹100 haircut, but booking remains pending_payment until owner verifies
    const b1Res = await api('/api/bookings', 'POST', {slot: slot1.id, name: 'Pay User', phone: '9876543210', notes: '', utr: '432198765432'}, custCookie);
    assert.equal(b1Res.status, 201);
    const b1 = await b1Res.json();
    assert.equal(b1.status, 'pending_payment');
    assert.deepEqual(b1.payment, {amount: 100, utr: '432198765432', status: 'pending_verification'});

    // Held pending_payment slot is no longer available to another booking
    assert.equal((await (await api('/api/slots?service=haircut&date=2030-05-01')).json()).length, 0);

    // Duplicate UTR rejected
    assert.equal((await api('/api/bookings', 'POST', {slot: slot2.id, name: 'Pay User', phone: '9876543210', notes: '', utr: '432198765432'}, custCookie)).status, 409);

    // Expensive service charges ₹200 advance (also works with blank UTR alongside another blank-UTR booking)
    const b2Res = await api('/api/bookings', 'POST', {slot: slot2.id, name: 'Pay User', phone: '9876543210', notes: '', utr: ''}, custCookie);
    assert.equal(b2Res.status, 201);
    const b2 = await b2Res.json();
    assert.equal(b2.status, 'pending_payment');
    assert.deepEqual(b2.payment, {amount: 200, utr: '', status: 'pending_verification'});

    // Owner rejects b1 payment -> booking becomes cancelled and slot1 reopens!
    const rejRes = await api('/api/owner/payment-status', 'POST', {id: b1.id, status: 'rejected'}, ownerCookie);
    assert.equal(rejRes.status, 200);
    assert.equal((await rejRes.json()).bookingStatus, 'cancelled');
    assert.equal((await (await api('/api/slots?service=haircut&date=2030-05-01')).json()).length, 1);
    assert.equal((await (await api('/api/slots')).json()).length, 1);

    // Customer live status endpoint reflects pending_payment before verification
    const statusBefore = await api('/api/bookings/status?id=' + b2.id, 'GET', undefined, custCookie);
    assert.equal(statusBefore.status, 200);
    assert.equal((await statusBefore.json()).status, 'pending_payment');

    // Another customer cannot read this booking status
    const otherCookie = token(await api('/api/customer/register', 'POST', {username: 'other-user', name: 'Other', phone: '9876543211', password: custPass}));
    assert.equal((await api('/api/bookings/status?id=' + b2.id, 'GET', undefined, otherCookie)).status, 404);

    // Owner verifies b2 payment -> booking becomes confirmed and status endpoint updates!
    const verRes = await api('/api/owner/payment-status', 'POST', {id: b2.id, status: 'verified'}, ownerCookie);
    assert.equal(verRes.status, 200);
    assert.equal((await verRes.json()).bookingStatus, 'confirmed');
    const statusAfter = await (await api('/api/bookings/status?id=' + b2.id, 'GET', undefined, custCookie)).json();
    assert.equal(statusAfter.status, 'confirmed');
    assert.equal(statusAfter.payment_status, 'verified');
    const ownerBookings = await (await api('/api/owner/bookings', 'GET', undefined, ownerCookie)).json();
    const verifiedBooking = ownerBookings.find(x => x.id === b2.id);
    assert.equal(verifiedBooking.status, 'confirmed');
    assert.equal(verifiedBooking.payment_amount, 200);
    assert.equal(verifiedBooking.payment_utr, '');
    assert.equal(verifiedBooking.payment_status, 'verified');

    const custBookings = await (await api('/api/customer/bookings', 'GET', undefined, custCookie)).json();
    assert.equal(custBookings.find(x => x.id === b2.id).status, 'confirmed');
    assert.equal(custBookings.find(x => x.id === b2.id).payment_status, 'verified');
  } finally {
    if (child && child.exitCode === null) await new Promise(r => { child.once('exit', r); child.kill('SIGTERM'); });
    const resolved = path.resolve(temp);
    if (!resolved.startsWith(path.resolve(os.tmpdir()) + path.sep) || !path.basename(resolved).startsWith('vinayak-pay-')) throw Error('Unexpected cleanup path');
    fs.rmSync(resolved, {recursive: true, force: true});
  }
});
