for (const ext of ['.png', '.webp', '.jpg', '.mp3', '.wav']) {
  require.extensions[ext] = (module) => {
    module.exports = 0;
  };
}
