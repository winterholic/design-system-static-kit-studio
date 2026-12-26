import {defineConfig} from '@playwright/test';
const baseURL=process.env.DSK_TEST_BASE_URL;
const executablePath=process.env.DSK_CHROMIUM_EXECUTABLE;
if(!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL))throw Error('Explicit loopback DSK_TEST_BASE_URL required');
if(!executablePath)throw Error('Explicit local Chromium executable required');
export default defineConfig({testDir:'./e2e',workers:1,retries:0,timeout:60000,expect:{timeout:15000},use:{baseURL,browserName:'chromium',headless:true,launchOptions:{executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}},reporter:[['line'],['json',{outputFile:'../../browser-report.json'}]]});
