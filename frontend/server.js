// 在frontend目录下创建一个简单的代理服务器
// frontend/server.js
const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const path = require('path');

const app = express();
const PORT = 8080;

// 代理API请求到后端
app.use('/api', createProxyMiddleware({
    target: 'http://localhost:3000',
    changeOrigin: true,
    pathRewrite: {
        '^/api': '/api',
    },
}));

// 提供静态文件
app.use(express.static(path.join(__dirname)));

// 处理SPA路由
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`前端开发服务器运行在 http://localhost:${PORT}`);
    console.log(`API请求将代理到 http://localhost:3000`);
});