/** Uydurma örnek config. Gerçek cihaz verisi repoya girmez; "GIZLI" geçen her değer maskelenmelidir. */
export const FORTIOS_SAMPLE = `#config-version=FGT60F-7.4.4-FW-build2662-240514:opmode=0:vdom=0:user=admin
#conf_file_ver=1234567890
config system global
    set admintimeout 10
    set hostname "FW-MERKEZ"
end
config system interface
    edit "wan1"
        set ip 203.0.113.2 255.255.255.248
        set allowaccess ping https ssh
        set role wan
    next
    edit "internal"
        set ip 192.0.2.1 255.255.255.0
        set allowaccess ping https http telnet
        set alias "Kullanici LAN"
        set role lan
    next
    edit "dmz"
        set allowaccess ping
        set role dmz
    next
    edit "vpn-sube"
        set type tunnel
    next
    edit "port9"
        set status down
        set allowaccess http
    next
end
config system admin
    edit "admin"
        set trusthost1 192.0.2.0 255.255.255.0
        set password ENC GIZLIadmin==
        set ssh-public-key1 "ssh-rsa GIZLIrsa"
    next
    edit "yedek"
        set password "GIZLI iki \\" kelime"
    next
end
config system snmp community
    edit 1
        set name "GIZLIcommunity"
        config hosts
            edit 1
                set ip 192.0.2.40 255.255.255.255
            next
        end
    next
end
config vpn certificate local
    edit "Fortinet_SSL"
        set private-key "-----BEGIN ENCRYPTED PRIVATE KEY-----
GIZLIpem1
GIZLIpem2
-----END ENCRYPTED PRIVATE KEY-----"
        set comments "varsayilan; parola: GIZLIyorum"
    next
end
config vpn ipsec phase1-interface
    edit "vpn-sube"
        set interface "wan1"
        set psksecret ENC GIZLIpsk
    next
end
config system password-policy
    set status enable
end
config system automation-action
    edit "webhook"
        set uri "https://kullanici:GIZLIuri@hook.example.test/x"
        config http-headers
            edit 1
                set key "Authorization"
                set value "Bearer GIZLIbearer"
            next
        end
    next
end
config log syslogd setting
    set status enable
    set server "192.0.2.50"
end
config firewall policy
    edit 1
        set name "LAN-Internet"
        set srcintf "internal"
        set dstintf "wan1"
        set action accept
        set srcaddr "all"
        set dstaddr "all"
        set service "ALL"
        set logtraffic all
    next
    edit 2
        set srcintf "wan1" "vpn-sube"
        set dstintf "dmz"
        set action accept
        set service "HTTPS"
    next
    edit 3
        set srcintf "any"
        set dstintf "dmz"
        set action accept
        set service "HTTPS"
        set logtraffic disable
    next
    edit 4
        set srcintf "internal"
        set dstintf "dmz"
        set service "ALL"
    next
    edit 5
        set status disable
        set srcintf "internal"
        set dstintf "dmz"
        set action accept
        set service "ALL"
    next
end
`;
