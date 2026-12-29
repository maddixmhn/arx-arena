const arenaFetch = window.fetch.bind(window);
window.fetch = (input, options) => arenaFetch(
  typeof input === 'string' && /^\/api(?:[/?]|$)/.test(input)
    ? 'https://arx-arena.vercel.app' + input : input, options);
