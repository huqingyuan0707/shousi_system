const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { resetStorage } = require('./helpers/mock-wx');
const addressService = require('../miniprogram/services/address-service');

beforeEach(() => resetStorage());

const VALID = { name: ' 张三 ', phone: ' 13800138000 ', detail: ' 朝阳区望京街道 1 号院 ' };

test('normalizeAddress：去空格并返回规整后的字段', () => {
  const a = addressService.normalizeAddress(VALID);
  assert.deepEqual(a, { name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' });
});

test('normalizeAddress：校验必填项与格式', () => {
  assert.throws(() => addressService.normalizeAddress({}), /请填写收货人姓名/);
  assert.throws(() => addressService.normalizeAddress({ name: '张三', phone: '12345', detail: '详细地址五个字' }), /11 位手机号/);
  assert.throws(() => addressService.normalizeAddress({ name: '张三', phone: '13800138000', detail: '短' }), /不少于 5 个字/);
});

test('saveAddress：首条地址自动设为默认', () => {
  const first = addressService.saveAddress({ name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' });
  assert.ok(first.id);
  assert.equal(first.isDefault, true);
  assert.equal(addressService.getDefaultAddress().id, first.id);
});

test('saveAddress：新增默认地址会取消其他默认', () => {
  const first = addressService.saveAddress({ name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' });
  const second = addressService.saveAddress({
    name: '李四',
    phone: '13900139000',
    detail: '海淀区中关村大街 2 号',
    isDefault: true
  });
  const list = addressService.listAddresses();
  assert.equal(list.length, 2);
  assert.equal(list.find((a) => a.id === first.id).isDefault, false);
  assert.equal(list.find((a) => a.id === second.id).isDefault, true);
  assert.equal(addressService.getDefaultAddress().id, second.id);
});

test('saveAddress：编辑地址字段并保留默认状态', () => {
  const first = addressService.saveAddress({ name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' });
  const updated = addressService.saveAddress({
    id: first.id,
    name: '张三丰',
    phone: '13800138001',
    detail: '朝阳区阜通东大街 6 号院',
    isDefault: true
  });
  assert.equal(updated.name, '张三丰');
  assert.equal(updated.detail, '朝阳区阜通东大街 6 号院');
  assert.equal(addressService.listAddresses().length, 1);
});

test('saveAddress：编辑不存在的地址抛错', () => {
  assert.throws(
    () => addressService.saveAddress({ id: 'ghost', name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' }),
    /地址不存在/
  );
});

test('removeAddress：删除默认地址后由剩余第一条补位默认', () => {
  const a = addressService.saveAddress({ name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' });
  const b = addressService.saveAddress({ name: '李四', phone: '13900139000', detail: '海淀区中关村大街 2 号' });
  assert.equal(b.isDefault, false);

  const after = addressService.removeAddress(a.id);
  assert.equal(after.length, 1);
  assert.equal(after[0].id, b.id);
  assert.equal(after[0].isDefault, true);
  assert.equal(addressService.getAddress(a.id), null);
});

test('removeAddress：删除非默认地址不影响默认；无地址时默认返回 null', () => {
  const a = addressService.saveAddress({ name: '张三', phone: '13800138000', detail: '朝阳区望京街道 1 号院' });
  const b = addressService.saveAddress({ name: '李四', phone: '13900139000', detail: '海淀区中关村大街 2 号' });
  const after = addressService.removeAddress(b.id);
  assert.equal(after.length, 1);
  assert.equal(after[0].id, a.id);
  assert.equal(after[0].isDefault, true);

  addressService.removeAddress(a.id);
  assert.equal(addressService.getDefaultAddress(), null);
});