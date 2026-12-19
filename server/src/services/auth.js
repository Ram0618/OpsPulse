const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const error = require('../utils/httpError');

function secret() {
  if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32)
    throw Error('JWT configuration');
  return process.env.JWT_SECRET;
}

async function authenticate({ email, password }, register) {
  const key = secret();
  let user;
  if (register) {
    user = await User.create({ email, passwordHash: await bcrypt.hash(password, 12) });
  } else {
    user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash)))
      throw error(401, 'Invalid credentials');
  }
  return {
    token: jwt.sign({}, key, { subject: String(user._id), expiresIn: '1h', algorithm: 'HS256' }),
  };
}

function verify(token) {
  const key = secret();
  try {
    const { sub } = jwt.verify(token, key, { algorithms: ['HS256'] });
    if (!/^[a-f0-9]{24}$/i.test(sub)) throw Error();
    return sub;
  } catch {
    throw error(401, 'Sign in required');
  }
}

module.exports = { authenticate, verify };
