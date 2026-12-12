# Changelog

## [1.1.0](https://github.com/DiegoHeer/deckview/compare/v1.0.0...v1.1.0) (2026-12-12)


### Features

* **auth:** log failed sign-ins ([a6dc820](https://github.com/DiegoHeer/deckview/commit/a6dc8205c8283963024386d771419e29fbe043a0))
* **auth:** send Better Auth logs through the app logger ([31740e8](https://github.com/DiegoHeer/deckview/commit/31740e85c2f2743041def77361ea5408283cacde))
* **db:** add app_setting key-value table ([ea06238](https://github.com/DiegoHeer/deckview/commit/ea062387cf783dfad99a4c9ac8265624c2b423b3))
* error codes in the error page and the log, plus a start-up line ([4102d48](https://github.com/DiegoHeer/deckview/commit/4102d4851c409de85b52681b91e42b91fad0f2f2))
* log failed sign-ins, rejected uploads and hidden errors ([49960a5](https://github.com/DiegoHeer/deckview/commit/49960a5204fb356391798a480a8e747ace2b0921))
* log server request errors with their error code ([fdd07ba](https://github.com/DiegoHeer/deckview/commit/fdd07ba60d0ed8bc8b7868e4f2ec814fcc2ee59d))
* log the version and main settings at start-up ([f0e42cb](https://github.com/DiegoHeer/deckview/commit/f0e42cb754bd89667f7b934086e41b4f21558a08))
* **log:** add a shared pino logger ([2dba54f](https://github.com/DiegoHeer/deckview/commit/2dba54f4d9e04bf8ab180263487a47593ece4125))
* **log:** add a shared pino logger with LOG_LEVEL and LOG_FORMAT ([45cbd74](https://github.com/DiegoHeer/deckview/commit/45cbd7484e2b8c959b14177a98d980aab4e0bb3e))
* **mail:** admin email switches (storage and gate) ([1a27f2d](https://github.com/DiegoHeer/deckview/commit/1a27f2ddc620f3c358ac02ab67aa1f27fca4d968))
* **mail:** read and write the email switches ([3f5d8d6](https://github.com/DiegoHeer/deckview/commit/3f5d8d6012d4759e53f5cd7f8479637fe4039c04))
* **mail:** skip emails whose switch is off ([ecbb825](https://github.com/DiegoHeer/deckview/commit/ecbb8256b64440a7a257952e095e87eb21231b02))
* **settings:** add the Email settings page ([98fe44c](https://github.com/DiegoHeer/deckview/commit/98fe44cde8893dc834b29ef0ae23886850ab0d3b))
* **settings:** move Users into a Settings area ([16ad3a7](https://github.com/DiegoHeer/deckview/commit/16ad3a7c65367a1da1d9c20a8eb7aff85df4c6ee))
* **settings:** Settings area with email switches ([d743540](https://github.com/DiegoHeer/deckview/commit/d743540433671335a4bf7d8ae8b15443712ee7c1))
* show the error code on the error page ([d036457](https://github.com/DiegoHeer/deckview/commit/d036457405965e9f269e8b22ebeaed550f08d091))
* **upload:** keep the cause of an upload rejection ([660dcea](https://github.com/DiegoHeer/deckview/commit/660dcea758d1cdccb8cfa8f07cd0dd3a57089bb8))
* **upload:** log rejected uploads ([6c2cfc2](https://github.com/DiegoHeer/deckview/commit/6c2cfc26a3a6551bcb1a0411be3ab1a35a7205c3))


### Bug Fixes

* **auth:** never let the sign-in log break a sign-in ([e7f6998](https://github.com/DiegoHeer/deckview/commit/e7f699830aaa9887f50ca8583275c4084f332ccb))
* drop credentials from the URLs in the start-up line ([056f400](https://github.com/DiegoHeer/deckview/commit/056f400f950cc5f167792ae342f8ead36cf4f3fb))
* log failures that catches hid ([8ce0d77](https://github.com/DiegoHeer/deckview/commit/8ce0d772c451237292e306070de7b8afca30c7f6))
* log the route pattern, not the request path ([7d0d1fc](https://github.com/DiegoHeer/deckview/commit/7d0d1fcff736cd295a26c1930c995f8cb8923bd8))
* **log:** hide secrets at any depth and in child loggers ([296bd9f](https://github.com/DiegoHeer/deckview/commit/296bd9ffc86b847ecc1326a31857e263c62c2735))
* **settings:** save one email switch at a time ([1788cf6](https://github.com/DiegoHeer/deckview/commit/1788cf6104a965f7d640b75b5779686871772913))

## [1.0.0](https://github.com/DiegoHeer/deckview/compare/v0.1.0...v1.0.0) (2026-12-10)


### Bug Fixes

* **ci:** release only after the image exists, and tag the release commit's image ([3c69d0d](https://github.com/DiegoHeer/deckview/commit/3c69d0d01da4d8547e3e22d2e1048f84839fc98d))


### Miscellaneous Chores

* release 1.0.0 ([c733efc](https://github.com/DiegoHeer/deckview/commit/c733efc2f56eb2e7a3b6ed4112394fc74ff3e127))
