import { configureStore } from '@reduxjs/toolkit';
import gameReducer from './gameSlice.js';
import createSocketMiddleware from './socketMiddleware.js';

const createAppStore = createSocket =>
  configureStore({
    reducer: { game: gameReducer },
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware().concat(createSocketMiddleware(createSocket))
  });

export default createAppStore;
