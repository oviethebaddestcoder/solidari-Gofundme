import { storageService } from '../services/storage.service';

async function initStorage() {
  try {
    console.log('Initializing storage buckets...');
    await storageService.initializeBuckets();
    console.log('✅ Storage buckets initialized successfully');
    process.exit(0);
  } catch (error) {
    console.error('❌ Failed to initialize storage:', error);
    process.exit(1);
  }
}

initStorage();