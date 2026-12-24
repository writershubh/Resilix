const {defineConfig}=require('@playwright/test');
module.exports=defineConfig({testDir:'./exported',use:{baseURL:'http://127.0.0.1:3000',browserName:'chromium'},webServer:{command:'npm start',url:'http://127.0.0.1:3000',reuseExistingServer:!process.env.CI}});
