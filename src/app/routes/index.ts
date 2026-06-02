import express from "express";
import { UserRoutes } from "../modules/user/user.routes";
import { ProductRoutes } from "../modules/product/product.routes";
import { AuthRoutes } from "../modules/auth/auth.routes";
import { apiLimiter } from "../middlewares/rateLimiter";
import { OrderRoutes } from "../modules/order/order.routes";
import { AdminRoutes } from "../modules/admin/admin.routes";
import { OrderShipment } from "../modules/shipment/shipment.route";
import { PaymentRoutes } from "../modules/payment/payment.routes";
import { FaceBookFeed } from "../modules/facebookFeed/facebookFeed.routes";

const router = express.Router();

router.use(apiLimiter);

const moduleRoutes = [
  {
    path: "/user",
    route: UserRoutes,
  },
  {
    path: "/product",
    route: ProductRoutes,
  },
  {
    path: "/auth",
    route: AuthRoutes,
  },
  {
    path: "/order",
    route: OrderRoutes,
  },
  {
    path: "/shipment",
    route: OrderShipment,
  },
  {
    path: "/admin",
    route: AdminRoutes,
  },
  {
    path: "/payment",
    route: PaymentRoutes,
  },
  {
    path: "/",
    route: FaceBookFeed,
  },
];

moduleRoutes.forEach((route) => router.use(route.path, route.route));

export default router;
