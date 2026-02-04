// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../src/GhstPaymentRouter.sol";

contract DeployRouter is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("TESTNET_PRIVATE_KEY");
        
        vm.startBroadcast(deployerPrivateKey);

        // Deploy router
        GhstPaymentRouter router = new GhstPaymentRouter();
        
        console.log("GhstPaymentRouter deployed at:", address(router));

        vm.stopBroadcast();
    }
}
