"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildXMLFeed = exports.getActiveProducts = void 0;
// src/app/modules/facebookFeed/facebookFeed.service.ts
const client_1 = require("@prisma/client");
const xmlbuilder2_1 = require("xmlbuilder2");
const prisma_1 = __importDefault(require("../../../shared/prisma"));
/**
 * Fetch all active products from the database
 */
const getActiveProducts = () => __awaiter(void 0, void 0, void 0, function* () {
    const products = yield prisma_1.default.product.findMany({
        where: { stockStatus: client_1.StockStatus.IN_STOCK },
        include: { variants: true, images: true },
    });
    // Map null fields to undefined for TypeScript
    const mapped = products.map(p => {
        var _a, _b, _c, _d, _e, _f;
        return ({
            id: p.id,
            name: p.name,
            slug: (_a = p.slug) !== null && _a !== void 0 ? _a : undefined,
            sku: p.sku,
            regularPrice: (_b = p.regularPrice) !== null && _b !== void 0 ? _b : 0,
            salePrice: (_c = p.salePrice) !== null && _c !== void 0 ? _c : undefined,
            stockQuantity: (_d = p.stockQuantity) !== null && _d !== void 0 ? _d : undefined,
            stockStatus: p.stockStatus,
            shortDescription: (_e = p.shortDescription) !== null && _e !== void 0 ? _e : undefined,
            fullDescription: (_f = p.fullDescription) !== null && _f !== void 0 ? _f : undefined,
            variants: p.variants.map(v => {
                var _a, _b;
                return ({
                    color: (_a = v.color) !== null && _a !== void 0 ? _a : undefined,
                    size: (_b = v.size) !== null && _b !== void 0 ? _b : undefined,
                    quantity: v.quantity
                });
            }),
            images: p.images.map(i => i.url),
            categories: undefined,
            subCategories: undefined,
            tags: undefined,
            additionalInformation: undefined,
        });
    });
    return mapped;
});
exports.getActiveProducts = getActiveProducts;
/**
 * Build XML feed from product array
 */
const buildXMLFeed = (products) => __awaiter(void 0, void 0, void 0, function* () {
    const feed = (0, xmlbuilder2_1.create)({ version: "1.0", encoding: "UTF-8" })
        .ele("rss", { "xmlns:g": "http://base.google.com/ns/1.0", version: "2.0" })
        .ele("channel")
        .ele("title").txt("Realo Style").up()
        .ele("link").txt("https://realostyle.com").up()
        .ele("description").txt("Custom E-commerce Product Feed").up();
    products.forEach(product => {
        var _a;
        const variants = (_a = product.variants) !== null && _a !== void 0 ? _a : [{ quantity: product.stockQuantity }];
        variants.forEach(variant => {
            var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
            const item = feed.ele("item");
            item.ele("g:id").txt(product.sku + ((_a = variant.color) !== null && _a !== void 0 ? _a : "") + ((_b = variant.size) !== null && _b !== void 0 ? _b : ""));
            item.ele("g:title").txt(product.name);
            item.ele("g:description").txt(((_d = (_c = product.fullDescription) !== null && _c !== void 0 ? _c : product.shortDescription) !== null && _d !== void 0 ? _d : "").substring(0, 5000));
            item.ele("g:link").txt(`${process.env.FRONTEND_URL}/men/product/${(_e = product.slug) !== null && _e !== void 0 ? _e : ""}`);
            if (product.images && product.images.length > 0) {
                item.ele("g:image_link").txt(`${process.env.BACKEND_URL}${product.images[0]}`);
                product.images.slice(1).forEach(img => {
                    item.ele("g:additional_image_link").txt(`${process.env.BACKEND_URL}${img}`);
                });
            }
            item.ele("g:brand").txt("Colourrose");
            item.ele("g:condition").txt("new");
            item.ele("g:availability").txt(((_f = variant.quantity) !== null && _f !== void 0 ? _f : 0) > 0 ? "in stock" : "out of stock");
            item.ele("g:price").txt(`${(_h = (_g = product.salePrice) !== null && _g !== void 0 ? _g : product.regularPrice) !== null && _h !== void 0 ? _h : 0} BDT`);
            item.ele("g:color").txt((_j = variant.color) !== null && _j !== void 0 ? _j : "N/A");
            item.ele("g:size").txt((_k = variant.size) !== null && _k !== void 0 ? _k : "N/A");
            item.ele("g:item_group_id").txt(product.sku);
        });
    });
    return feed.end({ prettyPrint: true });
});
exports.buildXMLFeed = buildXMLFeed;
