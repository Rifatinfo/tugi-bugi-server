"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FaceBookFeed = void 0;
const express_1 = require("express");
const facebookFeed_controller_1 = require("./facebookFeed.controller");
const router = (0, express_1.Router)();
router.get('/facebook-feed', facebookFeed_controller_1.getFacebookFeed);
exports.FaceBookFeed = router;
