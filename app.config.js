const { iosClientId } = require('./config/google.json');

const ENDING = '.apps.googleusercontent.com';

/** Adds Google sign-in to app.json's settings. Google returns to the app through its client ID written backwards. */
module.exports = ({ config }) => {
  if (iosClientId === null) return config;
  if (!iosClientId.endsWith(ENDING)) throw new Error(`iosClientId in config/google.json must end in ${ENDING}`);
  const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.slice(0, -ENDING.length)}`;
  return { ...config, plugins: [...config.plugins, ['@react-native-google-signin/google-signin', { iosUrlScheme }]] };
};
