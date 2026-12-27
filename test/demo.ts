import nock from 'nock';
import { close, mockMarkets, step } from './fixtures.js';

// Offline preload for the CLI example. No HTTP request may leave the process.
nock.disableNetConnect();
Date.now = () => close + step / 2;
mockMarkets();
