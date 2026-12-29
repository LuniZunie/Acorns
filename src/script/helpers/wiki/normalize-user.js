const IPV6 = /(?:^|:)\s*((?:[0-9a-f]{1,4}:|::)[0-9a-f:]*:[0-9a-f:]*(?:\/\d{1,3})?)$/i;

export const normalizeUser = (function (user) {
    const name = user.trim().replaceAll("_", " "), ip = IPV6.exec(name)?.[1];
    if (ip) return ip.toUpperCase();

    const temp = name.split(":").pop().trim();

    return `${temp.charAt(0).toUpperCase()}${temp.slice(1)}`;
});
