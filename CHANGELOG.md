# Changelog

## [1.1.2](https://github.com/DiegoHeer/deckview/compare/v1.1.1...v1.1.2) (2026-12-28)


### Bug Fixes

* **auth:** end the provider session on sign-out ([6af8264](https://github.com/DiegoHeer/deckview/commit/6af82641a8683f2073a373c75a2dd70491763b9d))
* **auth:** end the provider session on sign-out ([042456f](https://github.com/DiegoHeer/deckview/commit/042456f0939133316c384985f748f67fdf816084))
* **deps:** update next, better-auth, fflate and snapdom ([c176805](https://github.com/DiegoHeer/deckview/commit/c176805ffb4c13e6b6db3365d4ac235cd22e86b1))

## [1.1.1](https://github.com/DiegoHeer/deckview/compare/v1.1.0...v1.1.1) (2026-12-25)


### Bug Fixes

* **upload:** give office2pdf the rebuilt zip again ([bb0a573](https://github.com/DiegoHeer/deckview/commit/bb0a573edadd60cb7a909ab50847d67a89e8e6a3))
* **upload:** update office2pdf to v0.12.1 ([2c7d9fd](https://github.com/DiegoHeer/deckview/commit/2c7d9fd09382915ff40bca7f00d3dbcefc6d181f))
* **upload:** update office2pdf to v0.12.1 ([5f45ef6](https://github.com/DiegoHeer/deckview/commit/5f45ef667ffc29bdd8bbf5f17060ce977213bae1))

## [1.1.0](https://github.com/DiegoHeer/deckview/compare/v1.0.0...v1.1.0) (2026-12-13)


### Features

* add an endpoint that logs browser errors ([6145d00](https://github.com/DiegoHeer/deckview/commit/6145d0094fe316eeea8876fea630da5e2dbf2b38))
* add Caddy and Cloudflare Tunnel compose setups ([6d4448a](https://github.com/DiegoHeer/deckview/commit/6d4448a72bf8e325408eafafacc00559cae2f2cb))
* add Caddy and Cloudflare Tunnel compose setups ([cb25798](https://github.com/DiegoHeer/deckview/commit/cb25798b62619fc611402a4df9482324eebef095))
* add deploy/basic compose setup with a named volume ([af60a10](https://github.com/DiegoHeer/deckview/commit/af60a10c13666de322542cf1851150bc3829bae3))
* add deploy/basic compose setup with a named volume ([8c7e273](https://github.com/DiegoHeer/deckview/commit/8c7e273c729ba976c99c5e73b055ec16b70018b7))
* **auth:** add OIDC_REQUIRE_VERIFIED_EMAIL to refuse unverified emails ([c2a174c](https://github.com/DiegoHeer/deckview/commit/c2a174c303b5eb2212bf3e680fc9223323fc2f10))
* **auth:** add OIDC_REQUIRE_VERIFIED_EMAIL to refuse unverified emails ([117343c](https://github.com/DiegoHeer/deckview/commit/117343cc92fe60c988d139895eafd017a8e36628))
* **auth:** check that the OIDC provider answers discovery ([799b822](https://github.com/DiegoHeer/deckview/commit/799b82226cef65bfb892975a7d3fa82ac4a8bc89))
* **auth:** generate the sign-in secret when AUTH_SECRET is unset ([5734499](https://github.com/DiegoHeer/deckview/commit/57344993e694e8a8899a7cd460e92c66ce83bf94))
* **auth:** log failed sign-ins ([a6dc820](https://github.com/DiegoHeer/deckview/commit/a6dc8205c8283963024386d771419e29fbe043a0))
* **auth:** make AUTH_SECRET optional ([dd8f75d](https://github.com/DiegoHeer/deckview/commit/dd8f75deba95ca67b996304edb5ee106568c4d46))
* **auth:** send Better Auth logs through the app logger ([31740e8](https://github.com/DiegoHeer/deckview/commit/31740e85c2f2743041def77361ea5408283cacde))
* **auth:** show when the OIDC provider cannot be reached ([fb730ae](https://github.com/DiegoHeer/deckview/commit/fb730aef4e07722e208eea8a63fd10e2350059f2))
* **auth:** show when the OIDC provider cannot be reached ([d15b6e9](https://github.com/DiegoHeer/deckview/commit/d15b6e928c6e7801f5bb60f2d21256866cb365e3))
* **db:** add app_setting key-value table ([ea06238](https://github.com/DiegoHeer/deckview/commit/ea062387cf783dfad99a4c9ac8265624c2b423b3))
* error codes in the error page and the log, plus a start-up line ([4102d48](https://github.com/DiegoHeer/deckview/commit/4102d4851c409de85b52681b91e42b91fad0f2f2))
* log admin actions to an audit log ([f3f9add](https://github.com/DiegoHeer/deckview/commit/f3f9add733a7a4e1b687a67e80b112de93d0ba76))
* log admin actions to an audit log ([4481486](https://github.com/DiegoHeer/deckview/commit/448148605018b188de3c9e3063bc60cc2485e9a2))
* log failed sign-ins, rejected uploads and hidden errors ([49960a5](https://github.com/DiegoHeer/deckview/commit/49960a5204fb356391798a480a8e747ace2b0921))
* log server request errors with their error code ([fdd07ba](https://github.com/DiegoHeer/deckview/commit/fdd07ba60d0ed8bc8b7868e4f2ec814fcc2ee59d))
* log the version and main settings at start-up ([f0e42cb](https://github.com/DiegoHeer/deckview/commit/f0e42cb754bd89667f7b934086e41b4f21558a08))
* **log:** add a shared pino logger ([2dba54f](https://github.com/DiegoHeer/deckview/commit/2dba54f4d9e04bf8ab180263487a47593ece4125))
* **log:** add a shared pino logger with LOG_LEVEL and LOG_FORMAT ([45cbd74](https://github.com/DiegoHeer/deckview/commit/45cbd7484e2b8c959b14177a98d980aab4e0bb3e))
* **mail:** admin email switches (storage and gate) ([1a27f2d](https://github.com/DiegoHeer/deckview/commit/1a27f2ddc620f3c358ac02ab67aa1f27fca4d968))
* **mail:** read and write the email switches ([3f5d8d6](https://github.com/DiegoHeer/deckview/commit/3f5d8d6012d4759e53f5cd7f8479637fe4039c04))
* **mail:** skip emails whose switch is off ([ecbb825](https://github.com/DiegoHeer/deckview/commit/ecbb8256b64440a7a257952e095e87eb21231b02))
* report browser errors to the server log ([10b720c](https://github.com/DiegoHeer/deckview/commit/10b720c887280adb0be17a2c9b3bff11ef6c7ae6))
* send browser errors to the server log ([02c2883](https://github.com/DiegoHeer/deckview/commit/02c28838bbf73a9f74b87c133e1c211b38e90f44))
* **settings:** add the Email settings page ([98fe44c](https://github.com/DiegoHeer/deckview/commit/98fe44cde8893dc834b29ef0ae23886850ab0d3b))
* **settings:** move Users into a Settings area ([16ad3a7](https://github.com/DiegoHeer/deckview/commit/16ad3a7c65367a1da1d9c20a8eb7aff85df4c6ee))
* **settings:** Settings area with email switches ([d743540](https://github.com/DiegoHeer/deckview/commit/d743540433671335a4bf7d8ae8b15443712ee7c1))
* show the error code on the error page ([d036457](https://github.com/DiegoHeer/deckview/commit/d036457405965e9f269e8b22ebeaed550f08d091))
* **ui:** add a system/light/dark theme switch ([1b70409](https://github.com/DiegoHeer/deckview/commit/1b70409956ed11608e38ce99e28681ba2c86738a))
* **ui:** add a system/light/dark theme switch to the account menu ([5f8bc67](https://github.com/DiegoHeer/deckview/commit/5f8bc67c4f8c70435680710995c664cb0e610632))
* **upload:** keep the cause of an upload rejection ([660dcea](https://github.com/DiegoHeer/deckview/commit/660dcea758d1cdccb8cfa8f07cd0dd3a57089bb8))
* **upload:** log rejected uploads ([6c2cfc2](https://github.com/DiegoHeer/deckview/commit/6c2cfc26a3a6551bcb1a0411be3ab1a35a7205c3))
* **viewer:** add the rule that places the comment box next to its mark ([29c2a2f](https://github.com/DiegoHeer/deckview/commit/29c2a2f6c79688bc63b25cfd4082d0592ee36c09))
* **viewer:** keep the current slide when switching versions ([8b26539](https://github.com/DiegoHeer/deckview/commit/8b2653974ae0a312a1966ba7d6c5f025361c9f59))
* **viewer:** keep the current slide when switching versions ([bdfe71b](https://github.com/DiegoHeer/deckview/commit/bdfe71bb2ae6c024ffd40ad93daab1dcbe2bbe11))
* **viewer:** open the new-comment box next to the pin or area ([0a1e0e8](https://github.com/DiegoHeer/deckview/commit/0a1e0e8725e4cd9a2b880dd63b430cf85cdc5df3))
* **viewer:** open the new-comment box next to the pin or area ([476550e](https://github.com/DiegoHeer/deckview/commit/476550e7c59f4845d12a99380cfae27e4335040c))


### Bug Fixes

* **auth:** harden the generated sign-in secret ([a78c8ee](https://github.com/DiegoHeer/deckview/commit/a78c8ee6c4aa3728e11291283a4eafaeebccf9cf))
* **auth:** never let the sign-in log break a sign-in ([e7f6998](https://github.com/DiegoHeer/deckview/commit/e7f699830aaa9887f50ca8583275c4084f332ccb))
* **auth:** stream the provider warning and word it by reason ([72a94e3](https://github.com/DiegoHeer/deckview/commit/72a94e31d0d9ad5470d0b567d368afa487ee792c))
* drop credentials from the URLs in the start-up line ([056f400](https://github.com/DiegoHeer/deckview/commit/056f400f950cc5f167792ae342f8ead36cf4f3fb))
* keep long browser errors and hide encoded secrets ([9e3d840](https://github.com/DiegoHeer/deckview/commit/9e3d8405706e8e9660c3c7a62c2af352d897f9b5))
* log expired mails and report unzip disk errors as server errors ([82e7019](https://github.com/DiegoHeer/deckview/commit/82e7019bf48984ea1a83ed02a2a8549b38119e0a))
* log failures that catches hid ([8ce0d77](https://github.com/DiegoHeer/deckview/commit/8ce0d772c451237292e306070de7b8afca30c7f6))
* log the route pattern, not the request path ([7d0d1fc](https://github.com/DiegoHeer/deckview/commit/7d0d1fcff736cd295a26c1930c995f8cb8923bd8))
* **log:** hide secrets at any depth and in child loggers ([296bd9f](https://github.com/DiegoHeer/deckview/commit/296bd9ffc86b847ecc1326a31857e263c62c2735))
* **mail:** log mails that expire or run out of retries ([1c688ea](https://github.com/DiegoHeer/deckview/commit/1c688ea2eefec5f80ad638f723ca4c1c98acd22d))
* pass AUTH_SECRET through in deploy/basic ([655237c](https://github.com/DiegoHeer/deckview/commit/655237ca732b22c51e7feb73b6b7e21256abb650))
* **proxy:** point the not-configured message to the docs site ([9de91e2](https://github.com/DiegoHeer/deckview/commit/9de91e29eae59e220f6599b04795d777ba27d591))
* say where to set the OIDC issuer and client ID ([6c95b67](https://github.com/DiegoHeer/deckview/commit/6c95b67ddd0d079f62037f0c50f070eda57f8d04))
* **settings:** save one email switch at a time ([1788cf6](https://github.com/DiegoHeer/deckview/commit/1788cf6104a965f7d640b75b5779686871772913))
* **ui:** draw the settings icon as a gear ([5804e1a](https://github.com/DiegoHeer/deckview/commit/5804e1a401554196ff07577a95a4d54a4e04fa81))
* **ui:** let the menu keys reach the theme switch ([c8f72a4](https://github.com/DiegoHeer/deckview/commit/c8f72a4b57e158beff6fe8f6de3cc883c863c5e0))
* **upload:** count every server-side errno as a server error ([87f7c34](https://github.com/DiegoHeer/deckview/commit/87f7c34531436efb75767a51a638d363f4ed5d78))
* **upload:** treat disk errors during unzip as server errors ([f63f17c](https://github.com/DiegoHeer/deckview/commit/f63f17ca4b0c45a437c1f86fe56eac43eba5d964))
* **viewer:** handle quick, early and animated swipes ([ef85ccb](https://github.com/DiegoHeer/deckview/commit/ef85ccb3b1a825bda8c5e48f1018593dfa018380))
* **viewer:** jump to a comment's slide in HTML decks ([6d1ee40](https://github.com/DiegoHeer/deckview/commit/6d1ee4030b821e615e82ec2aeda69e81b60073d7))
* **viewer:** keep slide keys stable when a deck writes the slide id into the address ([adc526c](https://github.com/DiegoHeer/deckview/commit/adc526cbce67acc93b82ca47f7522b7cb36634f7))
* **viewer:** keep the comment box inside the frame when it fits nowhere ([4aa0785](https://github.com/DiegoHeer/deckview/commit/4aa0785612fa3fddbe9f9f78b956cf00edcabfb2))
* **viewer:** keep the slide after Make current and Back to the newest version ([05b31d9](https://github.com/DiegoHeer/deckview/commit/05b31d9cabfad8ca0e5c72785deeb440924e9c47))
* **viewer:** keep the slide after Make current and Back to the newest version ([68d6856](https://github.com/DiegoHeer/deckview/commit/68d6856417cf941a48f8258ba8a9c3d3e4973509))
* **viewer:** let a slide jump drive impress.js decks by index ([e1fa5bf](https://github.com/DiegoHeer/deckview/commit/e1fa5bf1996c12659f9078602d97c326944e0c6f))
* **viewer:** let the comment box take focus before it is placed ([0f61f58](https://github.com/DiegoHeer/deckview/commit/0f61f58b9ff6345124edfed0fc059cf4375edf20))
* **viewer:** one swipe moves one slide in decks that swipe on their own ([c484c45](https://github.com/DiegoHeer/deckview/commit/c484c451b8987b7ab04d01b85cfebe4b855e5fb4))
* **viewer:** one swipe moves one slide in decks that swipe on their own ([527ab62](https://github.com/DiegoHeer/deckview/commit/527ab6224d6297bbe3af932a3ecfc1bf03349c7f))
* **viewer:** stable slide keys and jump-to-slide for comments in HTML decks ([3bf078a](https://github.com/DiegoHeer/deckview/commit/3bf078a95145e10b2b4b055bd80a274f0735c350))

## [1.0.0](https://github.com/DiegoHeer/deckview/compare/v0.1.0...v1.0.0) (2026-12-10)


### Bug Fixes

* **ci:** release only after the image exists, and tag the release commit's image ([3c69d0d](https://github.com/DiegoHeer/deckview/commit/3c69d0d01da4d8547e3e22d2e1048f84839fc98d))


### Miscellaneous Chores

* release 1.0.0 ([c733efc](https://github.com/DiegoHeer/deckview/commit/c733efc2f56eb2e7a3b6ed4112394fc74ff3e127))
