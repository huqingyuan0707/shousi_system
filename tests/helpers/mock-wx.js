// Node 测试环境的 wx 存储 mock：存取做 JSON 深拷贝，模拟真实 Storage 的序列化语义
const memory = new Map();

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

global.wx = {
  getStorageSync(key) {
    return memory.has(key) ? clone(memory.get(key)) : '';
  },
  setStorageSync(key, value) {
    memory.set(key, clone(value));
  },
  removeStorageSync(key) {
    memory.delete(key);
  }
};

function resetStorage() {
  memory.clear();
}

module.exports = { resetStorage };