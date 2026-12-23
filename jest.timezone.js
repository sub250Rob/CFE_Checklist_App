// Tests of local dates and times give the same result on every computer.
module.exports = () => {
  process.env.TZ = 'America/Los_Angeles';
};
