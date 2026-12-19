const mongoose = require('mongoose');
const models = require('../models');

async function connectDatabase(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  try {
    await Promise.all(Object.values(models).map((model) => model.init()));
  } catch (error) {
    await mongoose.disconnect();
    throw error;
  }
}

module.exports = connectDatabase;
