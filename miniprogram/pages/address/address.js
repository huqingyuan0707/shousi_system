const addressService = require('../../services/address-service');

Page({
  data: {
    selectMode: false,
    list: [],
    formVisible: false,
    editingId: '',
    form: {
      name: '',
      phone: '',
      detail: '',
      isDefault: false
    }
  },

  onLoad(options) {
    this.setData({ selectMode: !!(options && options.select === '1') });
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const list = addressService.listAddresses().map(function (a) {
      return Object.assign({}, a);
    });
    this.setData({ list: list });
  },

  onSelect(e) {
    if (!this.data.selectMode) return;
    const id = e.currentTarget.dataset.id;
    const addr = addressService.getAddress(id);
    if (!addr) return;
    const channel = typeof this.getOpenerEventChannel === 'function' ? this.getOpenerEventChannel() : null;
    if (channel && channel.emit) {
      channel.emit('selectAddress', addr);
    }
    wx.navigateBack();
  },

  onAdd() {
    this.setData({
      formVisible: true,
      editingId: '',
      form: {
        name: '',
        phone: '',
        detail: '',
        isDefault: this.data.list.length === 0
      }
    });
  },

  onEdit(e) {
    const id = e.currentTarget.dataset.id;
    const addr = addressService.getAddress(id);
    if (!addr) return;
    this.setData({
      formVisible: true,
      editingId: addr.id,
      form: {
        name: addr.name,
        phone: addr.phone,
        detail: addr.detail,
        isDefault: !!addr.isDefault
      }
    });
  },

  onFormInput(e) {
    const field = e.currentTarget.dataset.field;
    if (!field) return;
    const form = Object.assign({}, this.data.form);
    form[field] = e.detail.value;
    this.setData({ form: form });
  },

  onDefaultChange(e) {
    const form = Object.assign({}, this.data.form, { isDefault: !!e.detail.value });
    this.setData({ form: form });
  },

  onCancelForm() {
    this.setData({ formVisible: false, editingId: '' });
  },

  onSave() {
    const f = this.data.form;
    try {
      addressService.saveAddress({
        id: this.data.editingId || undefined,
        name: f.name,
        phone: f.phone,
        detail: f.detail,
        isDefault: !!f.isDefault
      });
    } catch (err) {
      wx.showToast({ title: (err && err.message) || '保存失败', icon: 'none', duration: 2000 });
      return;
    }
    this.setData({ formVisible: false, editingId: '' });
    wx.showToast({ title: '地址已保存', icon: 'success' });
    this.refresh();
  },

  onDelete(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除地址',
      content: '确定删除该收货地址吗？',
      success: (res) => {
        if (!res.confirm) return;
        addressService.removeAddress(id);
        this.refresh();
      }
    });
  },

  noop() {}
});